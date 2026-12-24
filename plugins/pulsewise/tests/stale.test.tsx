// PulseWise · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Holds: stale and failed jobs: whose bar and which list's points they may show on, and when they leave.
// Needs: nothing of PulseWise's own.
// Gives: nothing; run with the whole folder (claude plugin test)

// Stale and failed jobs (2026-12-16): a job counts only on its own chat's bar and its own list's points; a dead one leaves.

import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'

const BAND = {
  plugin: 'pulsewise',
  component: 'AbovePrompt',
  props: { hasSurvey: false, isCollapsed: false, isWorking: true, maxRows: 30, bodyColumns: 90, scroll: { offset: 0, bodyRows: 30 }, view: {} },
} as const

const PLAN = 'mcp__ccd_turn__update_plan'

const pathOf = (e: unknown) =>
  String((e as { path?: unknown }).path ?? '')
    .replace(/\\/g, '/')
    .replace(/^[A-Za-z]:(?=\/)/, '')

/** A chat with a jobs folder: each file's body is made at each read, and read again only when its mtime moves. */
const chat = (on: On, env: Record<string, string> = {}) => {
  const clock = mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x', ...env })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.id', () => ({ value: 'chat-1' }))
  on('session.root', () => ({ value: '/projects/demo' }))
  on('tool.call', () => ({ result: {} }))
  const files = new Map<string, { mtime: number; body: () => Record<string, unknown> }>()
  on('fs.list', (_, e) => ({
    value: pathOf(e).includes('/jobs') ? [...files].map(([id, file]) => ({ name: `${id}.json`, kind: 'file', size: 10, mtimeMs: file.mtime, isLink: false })) : [],
  }))
  on('fs.read', (_, e) => {
    const id = [...files.keys()].find(one => pathOf(e).endsWith(`/jobs/${one}.json`))
    const file = id === undefined ? undefined : files.get(id)
    if (!file) throw new Error('missing')
    return { value: JSON.stringify(file.body()) }
  })
  on('fs.write', () => ({ value: undefined }))
  return { clock, files }
}

const job = (o: Record<string, unknown>) => ({
  id: 'j', name: 'Job', point: null, session: 'chat-1', host_session: 'local_x', pid: null, heartbeat: false, ttl_ms: 1_800_000,
  script: 'progress.py', argv: '', started: Date.now(), updated: Date.now(), ended: null, state: 'running', message: null,
  steps: [{ name: 'Frames', state: 'running', done: 4, total: 14, unit: null, weight: null, est_ms: null, started: Date.now(), ended: null }],
  ...o,
})

const listA = [
  { content: 'Read the notes', status: 'completed' },
  { content: 'Make the changes', status: 'completed' },
  { content: 'Find the taskbar parts', status: 'in_progress' },
]
const listB = [
  { content: 'Port the dock', status: 'completed' },
  { content: 'Draw the icons', status: 'completed' },
  { content: 'Wire the hover', status: 'in_progress' },
]

const drawn = async ($: Engine) => {
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const text = JSON.stringify(await ui.drawn())
  await ui.unmount()
  return text
}

test("a failed job on list A's point 3 never shows on list B's point 3, though its file is written again", async ($, on) => {
  const { clock, files } = chat(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: listA })
  const began = Date.now() - 5 * 60_000
  files.set('j-helper', { mtime: 1, body: () => job({ id: 'j-helper', name: 'Helper taskbar', point: '3', started: began, updated: Date.now(), state: 'failed', ended: Date.now(), message: 'halted' }) })
  await clock.advance(1100)
  // While list A is current, its failed job shows, failed.
  expect(await drawn($)).toContain('Helper taskbar')
  await $.tool.call({ tool: PLAN, scope: 'new_task', items: listB })
  // The file is written again after the new list (a late end, a re-read after a restart).
  const file = files.get('j-helper')
  if (file) file.mtime = 2
  await clock.advance(1100)
  const text = await drawn($)
  expect(text).toContain('Wire the hover')
  expect(text).not.toContain('Helper taskbar')
  expect(text).not.toContain('halted')
})

test('a running job of an earlier list read only after a new list joins no point by its number, nor the one running', async ($, on) => {
  const { clock, files } = chat(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: listA })
  await $.tool.call({ tool: PLAN, scope: 'new_task', items: listB })
  files.set('j-old', { mtime: 1, body: () => job({ id: 'j-old', name: 'Helper taskbar', point: '3', started: Date.now() - 5 * 60_000 }) })
  await clock.advance(1100)
  const text = await drawn($)
  expect(text).not.toContain('Wire the hover: Helper taskbar')
  expect(text).not.toContain('point 3 · 4 / 14')
})

test("a job of this session started under another chat (another host session) never shows, even on the same point number", async ($, on) => {
  const { clock, files } = chat(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: listA })
  files.set('j-other', { mtime: 1, body: () => job({ id: 'j-other', name: 'Clean-up and suite', point: '3', host_session: 'local_other' }) })
  await clock.advance(1100)
  expect(await drawn($)).not.toContain('Clean-up and suite')
})

test('a failed job of the current list still shows, failed', async ($, on) => {
  const { clock, files } = chat(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: listA })
  files.set('j-now', { mtime: 1, body: () => job({ id: 'j-now', name: 'Helper taskbar', point: '3', state: 'failed', ended: Date.now(), message: 'exit code 1' }) })
  await clock.advance(1100)
  const text = await drawn($)
  expect(text).toContain('Helper taskbar: stopped, point 3')
})

test('a failed job leaves a point renamed in place: the new name is other work', async ($, on) => {
  const { clock, files } = chat(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: listA })
  files.set('j-helper', { mtime: 1, body: () => job({ id: 'j-helper', name: 'Helper taskbar', point: '3', state: 'failed', ended: Date.now(), message: 'halted' }) })
  await clock.advance(1100)
  expect(await drawn($)).toContain('Helper taskbar')
  await $.tool.call({ tool: PLAN, scope: 'continuation', items: [listA[0], listA[1], { content: 'Wire the hover', status: 'in_progress' }] })
  const text = await drawn($)
  expect(text).toContain('Wire the hover')
  expect(text).not.toContain('Helper taskbar')
})

test('a heartbeat job that stopped beating is reaped when the process list cannot be read: its point no longer runs on it', async ($, on) => {
  const { clock, files } = chat(on, { APPDATA: 'C:/Users/me/AppData/Roaming' })
  on('process.run', () => {
    throw new Error('tasklist did not run')
  })
  const heard = Date.now() - 3 * 60_000
  files.set('j-beat', { mtime: 1, body: () => job({ id: 'j-beat', name: 'Intro frames', pid: 4242, heartbeat: true, ttl_ms: null, script: 'render.py', started: heard - 60_000, updated: heard }) })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Render the intro', status: 'in_progress' }, { content: 'Check it', status: 'pending' }] })
  await clock.advance(1100)
  const text = await drawn($)
  expect(text).toContain('Intro frames: stopped')
  expect(text).not.toContain('no report')
})

test("a running job of an earlier list that fails leaves the bar: its failure never shows on this list", async ($, on) => {
  const { clock, files } = chat(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: listA })
  await $.tool.call({ tool: PLAN, scope: 'new_task', items: listB })
  const began = Date.now() - 5 * 60_000
  let state = 'running'
  files.set('j-old', { mtime: 1, body: () => job({ id: 'j-old', name: 'Wire the hover icons', point: '3', started: began, state, ended: state === 'running' ? null : Date.now(), message: state === 'running' ? null : 'halted' }) })
  await clock.advance(1100)
  // Still running, it shows under the point named like it.
  expect(await drawn($)).toContain('Wire the hover icons')
  state = 'failed'
  const file = files.get('j-old')
  if (file) file.mtime = 2
  await clock.advance(1100)
  const text = await drawn($)
  expect(text).not.toContain('Wire the hover icons')
  expect(text).not.toContain('halted')
})
