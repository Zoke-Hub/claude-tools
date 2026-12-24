// PulseWise · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Holds: background work's life: ends told once, silent and gone jobs, processes, servers and waits, the taskbar flash.
// Needs: helpers, hooks/work-tasks.
// Gives: nothing; run with the whole folder (claude plugin test)

import type { On } from 'claude-code'
import { expect, mock } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import { isWaitOnly } from '../hooks/work-tasks'
import { backgroundBash, BAND, COUNT, countedChat, drawnText, helperJob, inProject, jobBody, jobFolder, notification, pathOf, PLAN, realWait, test, windowsJob } from './helpers'

/** A helper job "Render the intro", already listed, that started `ranMs` ago, on a host with `env`. */
const finishingJob = (on: On, env: Record<string, string>, ranMs: number) => {
  const began = Date.now() - ranMs
  const made = helperJob(on, { id: 'j-intro', name: 'Render the intro', started: () => began, env })
  made.job.written = true
  return made
}

test("a long job finishing on Windows flashes the Claude app's taskbar button, unless the app is in front", async ($, on) => {
  const clock = mock.clock(on, { now: Date.now() })
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  const { job, flashes } = finishingJob(on, { APPDATA: 'C:/Users/me/AppData/Roaming' }, 60_000)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Render the intro', status: 'in_progress' }, { content: 'Check it', status: 'pending' }] })
  await clock.advance(1100)
  expect(flashes()).toEqual([])
  job.ended = true
  await clock.advance(1100)
  const sent = flashes()
  expect(sent.length).toBe(1)
  // The script skips the flash while the app is in front, and flashes only the taskbar button until it comes forward.
  expect(sent[0]).toContain('GetForegroundWindow')
  expect(sent[0]).toContain('if ($apps.Id -contains $owner) { exit 0 }')
  expect(sent[0]).toContain('$f.dwFlags = 14')
  // Only the desktop app's own (Electron) windows: never a console window of the claude command line.
  expect(sent[0]).toContain('"Chrome_WidgetWin_1"')
})

test('off Windows, or for a short job, nothing flashes', async ($, on) => {
  const clock = mock.clock(on, { now: Date.now() })
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  // A Mac or Linux host: no APPDATA.
  const { job, flashes } = finishingJob(on, {}, 60_000)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Render the intro', status: 'in_progress' }] })
  await clock.advance(1100)
  job.ended = true
  await clock.advance(1100)
  expect(flashes()).toEqual([])
})

test('on Windows a job that took only seconds ends without a flash', async ($, on) => {
  const clock = mock.clock(on, { now: Date.now() })
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  const { job, flashes } = finishingJob(on, { APPDATA: 'C:/Users/me/AppData/Roaming' }, 5_000)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Render the intro', status: 'in_progress' }] })
  await clock.advance(1100)
  job.ended = true
  await clock.advance(1100)
  expect(flashes()).toEqual([])
})

test("a task's end that lands while the poll waits on a file is kept, not written over by the poll", async ($, on) => {
  const clock = mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x' })
  inProject(on)
  backgroundBash(on)
  let isSlow = false
  let mtime = 1
  const job = jobBody({ id: 'j-stills', name: 'Export the stills' })
  on('fs.list', (_, e) => ({ value: pathOf(e).includes('/jobs') ? [{ name: 'j-stills.json', kind: 'file', size: 10, mtimeMs: mtime, isLink: false }] : [] }))
  on('fs.read', async (_, e) => {
    if (isSlow && pathOf(e).includes('/jobs/')) await clock.sleep(500)
    return { value: JSON.stringify(job) }
  })
  on('fs.write', () => ({ value: undefined }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Render the cut', status: 'in_progress' }, { content: 'Export the stills', status: 'pending' }] })
  await $.tool.call({ tool: 'Bash', command: 'python3 render.py', description: 'Render the cut', run_in_background: true })
  await clock.advance(1100)
  // The job's file changes, and this time it takes a while to read: the poll waits on it…
  isSlow = true
  mtime = 2
  await clock.advance(1000)
  // …when the background command's end arrives, and is written first.
  await $.session.append(notification('bg-late-1'))
  await clock.advance(600)

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'toggle-done' })
  const drawn = await drawnText(ui)
  expect(drawn).toContain('Render the cut · ')
  expect(drawn).toContain('Render the cut: done')
  await ui.unmount()
})

test('a job past its ttl goes silent, not failed; it runs again when it reports, and its real end is logged and told once', async ($, on) => {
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
  const began = Date.now() - 60_000
  let state = 'running'
  files.set('j-batch', { mtime: 1, body: () => jobBody({ id: 'j-batch', name: 'Batch the frames', ttl_ms: 200, started: began, state, ended: state === 'done' ? Date.now() : null }) })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Batch the frames', status: 'in_progress' }, { content: 'Check them', status: 'pending' }] })
  await clock.advance(1100)
  // Past its ttl with no report.
  await realWait(300)
  await clock.advance(6000)
  let ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  let drawn = await drawnText(ui)
  expect(drawn).toContain('Batch the frames: no report')
  expect(drawn).not.toContain('stopped reporting')
  expect(toasts).toEqual([])
  await ui.unmount()
  // It reports again: it runs.
  const file = files.get('j-batch')
  if (file) file.mtime = 2
  await clock.advance(1000)
  ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await drawnText(ui)).toContain('Batch the frames: 29%')
  await ui.unmount()
  // Its file says done: its real end, in "Done so far" and in one toast.
  state = 'done'
  if (file) file.mtime = 3
  await clock.advance(1000)
  ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'toggle-done' })
  drawn = await drawnText(ui)
  expect(drawn).toContain('Batch the frames · 1m')
  expect(drawn).not.toContain('stopped reporting')
  expect(toasts.length).toBe(1)
  expect(toasts[0]).toContain('Finished: Batch the frames')
  await ui.unmount()
})

test('on Windows a job unheard for a while whose process tasklist lists runs on', async ($, on) => {
  await windowsJob($, on, 'alive')
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const drawn = await drawnText(ui)
  expect(drawn).toContain('Intro frames: 29%')
  expect(drawn).not.toContain('stopped')
  await ui.unmount()
})

test('a job unheard for a while goes silent, not failed, when the process list cannot be read', async ($, on) => {
  await windowsJob($, on, 'broken')
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const drawn = await drawnText(ui)
  expect(drawn).toContain('Intro frames: no report')
  expect(drawn).not.toContain('stopped')
  await ui.unmount()
})

test('on Windows a job whose process is gone fails once, and its end is written to its file', async ($, on) => {
  const { clock, writes } = await windowsJob($, on, 'gone')
  await clock.advance(10_000)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await drawnText(ui)).toContain('Done · 1"')
  await ui.press({ key: 'toggle-done' })
  expect(await drawnText(ui)).toContain('Intro frames · stopped (the script ended without finishing)')
  await ui.unmount()
  expect(writes.some(w => w.path.endsWith('/jobs/j-win.json') && w.text.includes('"state":"failed"'))).toBe(true)
})

/** A background command run through the helper (`progress.py run … -- python3 render.py`) and the helper's job for it. */
const coveredRender = async ($: Engine, on: On) => {
  const clock = mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x' })
  inProject(on)
  backgroundBash(on)
  const { files } = jobFolder(on)
  const job = { state: 'running' }
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'Bash', command: 'python3 ~/.claude/progress/progress.py run --name "Render frames" -- python3 render.py', description: 'Render frames', run_in_background: true })
  const began = Date.now()
  files.set('j-run', {
    mtime: 1,
    body: () => jobBody({ id: 'j-run', name: 'Render frames', pid: 77, heartbeat: true, ttl_ms: null, script: 'render.py', started: began, state: job.state, ended: job.state === 'running' ? null : Date.now() }),
  })
  await clock.advance(1100)
  return { clock, files, job }
}

test('a command its helper job reports is not counted itself: the bar finishes with the job', async ($, on) => {
  const { clock, files, job } = await coveredRender($, on)
  job.state = 'done'
  const file = files.get('j-run')
  if (file) file.mtime = 2
  await clock.advance(1000)
  // The command's own end has not come yet (it comes a moment after its job's).
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal', isWorking: false } as never)
  expect(await drawnText(ui)).toContain('Done ·')
  await ui.unmount()
})

test('stopping a command its helper job reports stops the job too', async ($, on) => {
  await coveredRender($, on)
  await $.tool.call({ tool: 'TaskStop', task_id: 'bg-late-1' } as never)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'toggle-done' })
  expect(await drawnText(ui)).toContain('Render frames · stopped')
  await ui.unmount()
})

test('a server left running is kept off the pulse: no "Other work" beat, a track that says serving, and the list can finish', async ($, on) => {
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x' })
  inProject(on)
  on('tool.call', (_, e) => (e.tool === 'Bash' ? { result: { stdout: '', stderr: '', interrupted: false, backgroundTaskId: 'bg-serve' } } : { result: {} }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'Bash', command: 'python -m http.server 8080', description: 'Serve the highlight preview on this PC', run_in_background: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Build the page', status: 'in_progress' }, { content: 'Check it', status: 'pending' }] })
  let ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  let drawn = await drawnText(ui)
  expect(drawn).not.toContain('Other work')
  expect(drawn).toContain('serving')
  await ui.unmount()
  await $.tool.call({ tool: 'mcp__ccd_turn__wrap_up', recap: 'done' })
  ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  drawn = await drawnText(ui)
  expect(drawn).toContain('100%')
  await ui.unmount()
})

test('background work running on with no count is asked about after 20 calls; finished: true ends it, service: true moves it off', async ($, on) => {
  await countedChat($, on)
  await $.tool.call({ tool: 'Bash', command: 'python3 crunch.py', description: 'Crunch the numbers', run_in_background: true })
  const call = () => $.tool.call({ tool: 'Read', file_path: '/projects/demo/data.csv' })
  const said: string[] = []
  for (let i = 0; i < 20; i += 1) said.push(JSON.stringify(await call()))
  expect(said.slice(0, 19).some(text => text.includes('background command'))).toBe(false)
  expect(said[19]).toContain('background command \\"Crunch the numbers\\" has run 20 of your calls with no count')
  expect(said[19]).toContain('service: true')
  // Claude says its work is done: it ends, and nothing more is asked.
  expect(JSON.stringify(await $.tool.call({ tool: COUNT, work: 'Crunch the numbers', finished: true }))).toContain('Crunch the numbers\\": done.')
  const after: string[] = []
  for (let i = 0; i < 45; i += 1) after.push(JSON.stringify(await call()))
  expect(after.some(text => text.includes('background command'))).toBe(false)
  // Work the bar can't find is answered plainly.
  expect(JSON.stringify(await $.tool.call({ tool: COUNT, work: 'Nothing like it', service: true }))).toContain('No background work named')
})

test('a wake-up timer or a loop waiting for a file never shows on the bar, nor its end; a real job beside them does', async ($, on) => {
  inProject(on)
  let n = 0
  on('tool.call', (_, e) =>
    e.tool === 'Bash' && (e as { run_in_background?: boolean }).run_in_background
      ? { result: { stdout: '', stderr: '', interrupted: false, backgroundTaskId: `bg${++n}` } }
      : { result: {} },
  )
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Read the curves', status: 'in_progress' }, { content: 'Report back', status: 'pending' }] })
  await $.tool.call({ tool: 'Bash', command: 'sleep 600; echo "10-minute check of the curves"', description: 'Wake me in 10 minutes to check the curves', run_in_background: true })
  await $.tool.call({ tool: 'Bash', command: 'until [ -f /tmp/curves/done.json ]; do sleep 5; done; echo ready', description: 'Tell me when the curves file lands', run_in_background: true })
  await $.tool.call({ tool: 'Bash', command: 'python3 pull_curves.py', description: 'Pull the Shorts curves', run_in_background: true })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'open-p:0' })
  let drawn = await drawnText(ui)
  expect(drawn).toContain('Pull the Shorts curves')
  expect(drawn).not.toContain('Wake me')
  expect(drawn).not.toContain('curves file lands')
  await ui.press({ key: 'open-p:0' })
  // The timer goes off: no line in Done, no toast.
  await $.session.append(notification('bg1'))
  drawn = await drawnText(ui)
  expect(drawn).not.toContain('Wake me')
  expect(await ui.find({ key: 'toggle-done' })).toBeUndefined()
  await ui.unmount()
  // What counts as only waiting, and what does not.
  for (const command of ['sleep 600; echo "check"', 'Start-Sleep -Seconds 600; Write-Output "check"', 'while kill -0 4242 2>/dev/null; do sleep 10; done', 'for i in $(seq 60); do [ -f out.json ] && break; sleep 10; done'])
    expect(isWaitOnly(command)).toBe(true)
  for (const command of ['python3 render.py', 'sleep 5 && python3 render.py', 'for f in *.mp4; do ffmpeg -i "$f" out.mp4; sleep 1; done', 'sleep 1; echo x | tee log.txt'])
    expect(isWaitOnly(command)).toBe(false)
})
