// PulseWise · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Holds: the other chats: Other pulses, their titles from the app's records, seen and gone.
// Needs: helpers.
// Gives: nothing; run with the whole folder (claude plugin test)

import type { On } from 'claude-code'
import { expect, mock } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import { BAND, COUNT, countedChat, drawnIdle, drawnText, inProject, MIN, pathOf, PLAN, realWait, test } from './helpers'

// The test runner has setTimeout; the type check knows only the engine's names.
declare const setTimeout: (callback: (...args: never[]) => void, ms: number) => unknown

test("every other local chat shows behind the toggle, a chat in another project with its folder's name, even with nothing running here", async ($, on) => {
  const clock = mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x' })
  inProject(on)
  const now = Date.now()
  const chat = (session: string, project: string, title: string) => ({
    session, host: `local_${session}`, project, parent: '', title, busy: true, pct: 40,
    line: '2. Render: Frames · 12 / 30 · 40%', updated: now,
    segs: [{ name: 'Plan', fill: 1, state: 'done', weight: 10000 }, { name: 'Render', fill: 0.4, state: 'running', weight: 30000 }],
  })
  const files: Record<string, unknown> = {
    'a.json': chat('chat-2', '/projects/demo', 'Second chat here'),
    'b.json': chat('chat-3', '/projects/elsewhere', 'Chat in another project'),
  }
  on('fs.list', (_, e) => {
    const path = pathOf(e)
    return { value: path.includes('/chats') ? Object.keys(files).map(name => ({ name, kind: 'file', size: 10, mtimeMs: 1, isLink: false })) : [] }
  })
  on('fs.read', (_, e) => {
    const path = pathOf(e)
    const name = Object.keys(files).find(one => path.includes(one))
    return { value: JSON.stringify(name ? files[name] : {}) }
  })
  on('fs.write', () => ({ value: undefined }))
  const opened: string[][] = []
  on('process.run', (_, e) => {
    opened.push((e as { argv: string[] }).argv)
    return { value: { exitCode: 0, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
  })

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await clock.advance(1100)

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await ui.find({ key: 'toggle-side' })).toBeDefined()
  await ui.press({ key: 'toggle-side' })
  const drawn = await drawnText(ui)
  expect(drawn).toContain('Second chat here')
  expect(drawn).toContain('Chat in another project')
  expect(drawn).toContain('elsewhere · 2. Render: Frames')
  expect(drawn).not.toContain('Open this chat')
  // A press on its row opens that chat through the app's own link.
  await ui.press({ key: 'chat-0-bar' })
  expect(await ui.find({ key: 'chat-0-name' })).toBeDefined()
  // The name is text in the round window that its highlight fills, so the two fit in any font (2026-12-28: a width
  // guessed for the Mac's font cut the highlight off at the name's last letter on Windows). It is in no picture.
  type Node = { type?: string; props?: Record<string, unknown>; children?: (Node | string)[] }
  const windowOf = (node: Node): Node | undefined =>
    String(node.props?.key).startsWith('chat-0-name-') ? node : (node.children ?? []).map(kid => (typeof kid === 'string' ? undefined : windowOf(kid))).find(Boolean)
  const nameWindow = windowOf((await ui.drawn()) as Node)
  expect(nameWindow?.props).toMatchObject({ overflow: 'hidden', borderStyle: 'single', paddingY: 0 })
  expect(nameWindow?.props?.width).toBeUndefined()
  expect(JSON.stringify(nameWindow?.children?.[0])).toContain('Second chat here')
  expect(JSON.stringify(await ui.drawn())).not.toMatch(/<svg[^]*?<tspan class=\\"t1\\">Second chat here/)
  expect(opened.some(argv => argv.includes('claude://code/continue?session=local_chat-2&source=desktop_action'))).toBe(true)
  await ui.unmount()
})

test('other chats keep the spot they took when first listed, oldest on top, however they update', async ($, on) => {
  const clock = mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x' })
  inProject(on)
  const now = Date.now()
  const chat = (session: string, title: string, busy: boolean, updated: number) => ({
    session, host: `local_${session}`, project: '/projects/demo', parent: '', title, busy, pct: 40, line: 'working', updated,
    segs: [{ name: 'Plan', fill: 0.4, state: 'running', weight: 10000 }],
  })
  const files: Record<string, unknown> = { 'a.json': chat('chat-2', 'First listed', true, now) }
  let mtime = 1
  on('fs.list', (_, e) => ({ value: pathOf(e).includes('/chats') ? Object.keys(files).map(name => ({ name, kind: 'file', size: 10, mtimeMs: mtime, isLink: false })) : [] }))
  on('fs.read', (_, e) => {
    const name = Object.keys(files).find(one => pathOf(e).includes(one))
    return { value: JSON.stringify(name ? files[name] : {}) }
  })
  on('fs.write', () => ({ value: undefined }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await clock.advance(1100)
  files['b.json'] = chat('chat-3', 'Listed later', true, now + 2000)
  mtime = 2
  await clock.advance(1100)
  // Both update again, the later one last: neither moves.
  files['a.json'] = chat('chat-2', 'First listed', true, now + 4000)
  files['b.json'] = chat('chat-3', 'Listed later', true, now + 5000)
  mtime = 3
  await clock.advance(1100)

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'toggle-side' })
  const drawn = await drawnText(ui)
  expect(drawn).toContain('First listed')
  expect(drawn).toContain('Listed later')
  expect(drawn.indexOf('First listed')).toBeLessThan(drawn.indexOf('Listed later'))
  await ui.unmount()
})

test('a stopped other chat stays until opened; one opened since it stopped is gone', async ($, on) => {
  const clock = mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x' })
  inProject(on)
  const now = Date.now()
  const stopped = (session: string, title: string, focusedAt: number | null) => ({
    session, host: `local_${session}`, project: '/projects/demo', parent: '', title, busy: false, isStopped: true, pct: 40, line: '',
    updated: now - 60_000, finishedAt: now - 60_000, focusedAt, segs: [{ name: 'Build', fill: 0.4, state: 'running', weight: 10000 }],
  })
  const files: Record<string, unknown> = {
    'a.json': stopped('chat-2', 'Stopped, not opened yet', now - 120_000),
    'b.json': stopped('chat-3', 'Stopped and opened since', now - 30_000),
  }
  on('fs.list', (_, e) => ({ value: pathOf(e).includes('/chats') ? Object.keys(files).map(name => ({ name, kind: 'file', size: 10, mtimeMs: 1, isLink: false })) : [] }))
  on('fs.read', (_, e) => {
    const name = Object.keys(files).find(one => pathOf(e).includes(one))
    return { value: JSON.stringify(name ? files[name] : {}) }
  })
  on('fs.write', () => ({ value: undefined }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await clock.advance(1100)

  // Nothing runs in this chat, yet the button shows for the stopped, unopened chat.
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await ui.find({ key: 'toggle-side' })).toBeDefined()
  await ui.press({ key: 'toggle-side' })
  const drawn = await drawnText(ui)
  expect(drawn).toContain('Stopped, not opened yet')
  expect(drawn).toContain('Other pulses · 1 stopped')
  expect(drawn).not.toContain('Stopped and opened since')
  await ui.unmount()
})

test('other pulses show only chats with a point open or work running: an empty or finished pulse is not listed', async ($, on) => {
  const clock = mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x' })
  inProject(on)
  const now = Date.now()
  const chat = (session: string, title: string, o: Record<string, unknown>) => ({
    session, host: `local_${session}`, project: '/projects/demo', parent: '', title, busy: false, pct: 100, line: '',
    updated: now - 1000, finishedAt: now - 60_000, focusedAt: now - 120_000, segs: [{ name: 'All', fill: 1, state: 'done', weight: 10000 }], ...o,
  })
  const files: Record<string, unknown> = {
    'a.json': chat('chat-2', 'Finished, not opened yet', {}),
    'b.json': chat('chat-3', 'Busy but empty', { busy: true, finishedAt: null, segs: [] }),
    'c.json': chat('chat-4', 'Work in progress', { busy: true, finishedAt: null, pct: 40, segs: [{ name: 'Build', fill: 0.4, state: 'running', weight: 10000 }] }),
  }
  on('fs.list', (_, e) => ({ value: pathOf(e).includes('/chats') ? Object.keys(files).map(name => ({ name, kind: 'file', size: 10, mtimeMs: 1, isLink: false })) : [] }))
  on('fs.read', (_, e) => {
    const name = Object.keys(files).find(one => pathOf(e).includes(one))
    return { value: JSON.stringify(name ? files[name] : {}) }
  })
  on('fs.write', () => ({ value: undefined }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await clock.advance(1100)

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'toggle-side' })
  const drawn = await drawnText(ui)
  expect(drawn).toContain('Work in progress')
  expect(drawn).not.toContain('Busy but empty')
  expect(drawn).not.toContain('Finished, not opened yet')
  await ui.unmount()
})

test('another chat waiting on the person shows "needs input" and stays; this chat reports the same', async ($, on) => {
  const clock = mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x' })
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  const now = Date.now()
  const waiting = {
    session: 'chat-2', host: 'local_chat-2', project: '/projects/demo', parent: '', title: 'Asks a question', busy: true, pct: 20,
    line: 'Needs your input: Claude asked a question and is waiting for your answer', needsInput: true,
    updated: now - 90_000, finishedAt: null, focusedAt: null, segs: [{ name: 'Plan', fill: 1, state: 'done', weight: 10000 }, { name: 'Ask', fill: 0, state: 'running', weight: 20000 }],
  }
  const writes: string[] = []
  on('fs.list', (_, e) => ({ value: pathOf(e).includes('/chats') ? [{ name: 'w.json', kind: 'file', size: 10, mtimeMs: 1, isLink: false }] : [] }))
  on('fs.read', () => ({ value: JSON.stringify(waiting) }))
  on('fs.write', (_, e) => {
    writes.push(JSON.stringify(e))
    return { value: undefined }
  })

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  // This chat: a list with points still open, and no turn running (Claude stopped and waits for a reply).
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Plan the beats', status: 'in_progress' }, { content: 'Build', status: 'pending' }] })
  await clock.advance(1100)

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(JSON.stringify(await ui.find({ key: 'toggle-side' }))).toContain('1 needs input')
  await ui.press({ key: 'toggle-side' })
  expect(await drawnText(ui)).toContain('Asks a question: needs input')
  await ui.unmount()
  expect(writes.some(w => w.includes('needsInput') && w.includes('true'))).toBe(true)
})

test('an idle other chat never shows; a stopped one seen before a restart stays gone; a new look is shared', async ($, on) => {
  const clock = mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x' })
  inProject(on)
  const now = Date.now()
  const chat = (session: string, title: string, finishedAt: number | null) => ({
    session, host: `local_${session}`, project: '/projects/demo', parent: '', title, busy: false, isStopped: !!finishedAt, pct: finishedAt ? 40 : 0, line: '',
    updated: now - 60_000, finishedAt, focusedAt: null, segs: finishedAt ? [{ name: 'All', fill: 0.4, state: 'running', weight: 10000 }] : [],
  })
  const files: Record<string, unknown> = {
    'a.json': chat('chat-2', 'Idle since it started', null),
    'b.json': chat('chat-3', 'Stopped, seen before the restart', now - 60_000),
    'c.json': chat('chat-4', 'Stopped, not seen yet', now - 60_000),
    '.seen.json': { 'chat-3': { finished: now - 60_000, at: now - 50_000 } },
  }
  const writes: string[] = []
  on('fs.list', (_, e) => ({ value: pathOf(e).includes('/chats') ? Object.keys(files).map(name => ({ name, kind: 'file', size: 10, mtimeMs: 1, isLink: false })) : [] }))
  on('fs.stat', () => ({ value: { kind: 'file', size: 10, mtimeMs: 1, isLink: false } }))
  on('fs.read', (_, e) => {
    const name = Object.keys(files).find(one => pathOf(e).includes(`/${one}`))
    return { value: JSON.stringify(name ? files[name] : {}) }
  })
  on('fs.write', (_, e) => {
    writes.push(JSON.stringify(e))
    return { value: undefined }
  })

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await clock.advance(1100)

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'toggle-side' })
  const drawn = await drawnText(ui)
  expect(drawn).toContain('Stopped, not seen yet')
  expect(drawn).not.toContain('Idle since it started')
  expect(drawn).not.toContain('Stopped, seen before the restart')
  // Looking at the open panel marks the chat as seen in the shared file, so other chats and later restarts know.
  await clock.advance(1100)
  expect(writes.some(one => one.includes('.seen.json') && one.includes('chat-4'))).toBe(true)
  await ui.unmount()
})

/**
 * A chat (local_x) whose app keeps records in several account folders under `root`: files by "<account>/<org>/<name>",
 * each with its text and changed time; `read` counts how often each was read. A folder named in `broken` can't be listed.
 * `folder` is where the session says it runs.
 */
const recordedChat = async ($: Engine, on: On, root: string, env: Record<string, string>, files: Map<string, { mtime: number; record: Record<string, unknown> }>, others: Record<string, unknown> = {}, broken = new Set<string>(), folder?: string) => {
  const clock = mock.clock(on, { now: Date.now() })
  mock.env(on, { CLAUDE_CODE_HOST_SESSION_ID: 'local_x', ...env })
  inProject(on, folder)
  on('tool.call', () => ({ result: {} }))
  const read = new Map<string, number>()
  const stored = new Map<string, string>()
  const entry = (name: string, kind: 'file' | 'dir', mtimeMs = 1) => ({ name, kind, size: 10, mtimeMs, isLink: false })
  const under = (path: string) => (path.startsWith(`${root}/`) ? path.slice(root.length + 1) : path === root ? '' : null)
  on('fs.list', (_, e) => {
    const path = pathOf(e)
    if (path.endsWith('/progress/chats')) return { value: Object.keys(others).map(name => entry(name, 'file')) }
    if (root.startsWith(`${path}/`) && path.endsWith('/Claude-Data')) return { value: [entry(root.slice(path.length + 1).split('/')[0] ?? '', 'dir')] }
    const at = under(path)
    if (at === null || broken.has(at)) throw new Error('missing')
    const inside = [...files].filter(([name]) => !at || name.startsWith(`${at}/`)).map(([name, file]) => [name.slice(at ? at.length + 1 : 0).split('/'), file] as const)
    const names = new Map(inside.map(([parts, file]) => [parts[0] ?? '', parts.length > 1 ? entry(parts[0] ?? '', 'dir') : entry(parts[0] ?? '', 'file', file.mtime)]))
    return { value: [...names.values()] }
  })
  on('fs.exists', (_, e) => ({ value: pathOf(e) === root || stored.has(pathOf(e)) }))
  on('fs.read', (_, e) => {
    const path = pathOf(e)
    const at = under(path)
    const file = at === null ? undefined : files.get(at)
    if (file && at !== null) {
      read.set(at, (read.get(at) ?? 0) + 1)
      return { value: JSON.stringify(file.record) }
    }
    const other = path.includes('/progress/chats/') ? others[path.split('/').pop() ?? ''] : undefined
    const text = other ? JSON.stringify(other) : stored.get(path)
    if (text === undefined) throw new Error('missing')
    return { value: text }
  })
  on('fs.write', (_, e) => {
    stored.set(pathOf(e), String((e as { text?: unknown }).text ?? ''))
    return { value: undefined }
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Edit the pages', status: 'in_progress' }, { content: 'Report back', status: 'pending' }] })
  await clock.advance(1100)
  const own = () => JSON.parse([...stored].find(([path]) => path.endsWith('/progress/chats/chat-1.json'))?.[1] ?? '{}') as { title?: string; focusedAt?: number }
  return { clock, read, own }
}
const MAC_RECORDS = '/home/me/Library/Application Support/Claude/claude-code-sessions'

for (const newest of [0, 1, 2])
  test(`a chat with a record in three accounts' folders goes by the newest one (folder ${newest + 1} of 3)`, async ($, on) => {
    const now = Date.now()
    const files = new Map<string, { mtime: number; record: Record<string, unknown> }>(
      ['a/o', 'b/o', 'c/o'].flatMap((dir, i) => [
        [`${dir}/local_x.json`, { mtime: 1, record: { title: `Title ${i}`, lastFocusedAt: now - (i === newest ? 1000 : 900_000 + i), isArchived: false } }] as const,
        [`${dir}/local_chat-2.json`, { mtime: 1, record: { title: `Other ${i}`, lastFocusedAt: now - (i === newest ? 1000 : 900_000 + i), isArchived: i !== newest } }] as const,
      ]),
    )
    const busy = { session: 'chat-2', host: 'local_chat-2', project: '/projects/demo', title: 'Old name', busy: true, pct: 40, line: '', updated: now, finishedAt: null, segs: [{ name: 'All', fill: 0.4, state: 'running', weight: 10000 }] }
    const { clock, own } = await recordedChat($, on, MAC_RECORDS, { HOME: '/home/me' }, files, { 'c2.json': busy })
    await clock.advance(4000)
    expect(own()).toMatchObject({ title: `Title ${newest}`, focusedAt: now - 1000 })
    // The other chat isn't archived in its newest record: listed, under that record's title.
    const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
    await ui.press({ key: 'toggle-side' })
    expect(await drawnText(ui)).toContain(`Other ${newest}`)
    await ui.unmount()
  })

test("a chat's only record is found in a folder without this chat's, a newer one takes over, and no unchanged file is read twice", async ($, on) => {
  const now = Date.now()
  const files = new Map<string, { mtime: number; record: Record<string, unknown> }>([
    ['a/o/local_x.json', { mtime: 1, record: { title: 'First', lastFocusedAt: now - 800_000 } }],
    ['b/o/local_chat-2.json', { mtime: 1, record: { title: 'Only in the second', lastFocusedAt: now - 900_000 } }],
    ['c/o/local_x.json', { mtime: 1, record: { title: 'Never opened' } }],
  ])
  const busy = { session: 'chat-2', host: 'local_chat-2', project: '/projects/demo', title: '', busy: true, pct: 40, line: '', updated: now + 60_000, finishedAt: null, segs: [{ name: 'All', fill: 0.4, state: 'running', weight: 10000 }] }
  const broken = new Set<string>()
  const { clock, read, own } = await recordedChat($, on, MAC_RECORDS, { HOME: '/home/me' }, files, { 'c2.json': busy }, broken)
  await clock.advance(4000)
  expect(own().title).toBe('First')
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'toggle-side' })
  expect(await drawnText(ui)).toContain('Only in the second')
  await ui.unmount()
  await clock.advance(15_000)
  expect([...read.values()]).toEqual([1, 1, 1])
  // A folder that can't be read is skipped; a new account's folder is found within the minute.
  broken.add('a/o')
  files.set('d/o/local_x.json', { mtime: 1, record: { title: 'Signed in anew', lastFocusedAt: now - 500 } })
  await clock.advance(70_000)
  // The chat's own file is written every 3 s at most, by the system's time.
  await new Promise<void>(resolve => setTimeout(resolve, 3100))
  await clock.advance(1100)
  expect(own()).toMatchObject({ title: 'Signed in anew', focusedAt: now - 500 })
  expect([...read.values()]).toEqual([1, 1, 1, 1])
})

test('a chat stopped with points still open, and opened since under the newer account, leaves "Other pulses"', async ($, on) => {
  const now = Date.now()
  const root = '/Users/me/AppData/Local/Claude-Data/claude_pkg/claude-code-sessions'
  const files = new Map<string, { mtime: number; record: Record<string, unknown> }>([
    ['a/o/local_x.json', { mtime: 1, record: { title: 'This chat', lastFocusedAt: now - 100_000 } }],
    ['a/o/local_chat-2.json', { mtime: 1, record: { title: 'Opened since', lastFocusedAt: now - 900_000 } }],
    ['a/o/local_chat-3.json', { mtime: 1, record: { title: 'Not opened since', lastFocusedAt: now - 900_000 } }],
    ['b/o/local_chat-2.json', { mtime: 1, record: { title: 'Opened since', lastFocusedAt: now - 10_000 } }],
  ])
  const stopped = (n: number) => ({ session: `chat-${n}`, host: `local_chat-${n}`, project: '/projects/demo', title: '', busy: false, isStopped: true, pct: 40, line: '', updated: now - 60_000, finishedAt: now - 60_000, segs: [{ name: 'All', fill: 0.4, state: 'running', weight: 10000 }] })
  await recordedChat($, on, root, { HOME: 'C:/Users/me', USERPROFILE: 'C:/Users/me', APPDATA: 'C:/Users/me/AppData/Roaming', LOCALAPPDATA: 'C:/Users/me/AppData/Local' }, files, { 'c2.json': stopped(2), 'c3.json': stopped(3) })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'toggle-side' })
  const drawn = await drawnText(ui)
  expect(drawn).toContain('Not opened since')
  expect(drawn).not.toContain('"Opened since')
  await ui.unmount()
})

test('one account with one folder reads as before, on macOS and Windows paths', async ($, on) => {
  const now = Date.now()
  const files = new Map([['a/o/local_x.json', { mtime: 1, record: { title: 'This chat', lastFocusedAt: now - 1000 } }]])
  const { clock, own } = await recordedChat($, on, '/Users/me/AppData/Roaming/Claude/claude-code-sessions', { HOME: 'C:/Users/me', USERPROFILE: 'C:/Users/me', APPDATA: 'C:\\Users\\me\\AppData\\Roaming' }, files)
  await clock.advance(4000)
  expect(own()).toMatchObject({ title: 'This chat', focusedAt: now - 1000 })
})

const SPARE = '/Users/me/.claude/spares/spare-StqQQZ'
/** Another chat at work in a folder, as its own file has it. */
const chatIn = (project: string, id = 'chat-2', title = 'The other chat') => ({ session: id, host: `local_${id}`, project, title, busy: true, pct: 40, line: '', updated: Date.now() + 60_000, finishedAt: null, segs: [{ name: 'All', fill: 0.4, state: 'running', weight: 10000 }] })
/** The rows of the other chats, as text. */
const otherRows = async ($: Engine) => {
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'toggle-side' })
  const drawn = await drawnText(ui)
  await ui.unmount()
  return drawn
}

test("a chat begun in a spare session's folder goes by the folder the app's record has, also when that comes later", async ($, on) => {
  const files = new Map<string, { mtime: number; record: Record<string, unknown> }>([['a/o/local_y.json', { mtime: 1, record: { title: 'Another' } }]])
  const { clock, own } = await recordedChat($, on, MAC_RECORDS, { HOME: '/home/me' }, files, { 'c2.json': chatIn('/Users/me/Projects/My Site') }, new Set(), SPARE)
  await clock.advance(4000)
  // Nothing better known yet: no project, and never the spare's folder.
  expect(own()).toMatchObject({ project: '' })
  files.set('a/o/local_x.json', { mtime: 1, record: { title: 'This chat', originCwd: '/Users/me/Projects/My Site', cwd: SPARE } })
  await clock.advance(6000)
  // The chat's own file is written every 3 s at most, by the system's time.
  await new Promise<void>(resolve => setTimeout(resolve, 3100))
  await clock.advance(1100)
  expect(own()).toMatchObject({ title: 'This chat', project: '/Users/me/Projects/My Site' })
})

test("a spare session's folder is never named on a chat's row, on macOS and Windows paths", async ($, on) => {
  const others = { 'c2.json': chatIn(SPARE, 'chat-2', 'Begun in a spare'), 'c3.json': chatIn('C:\\Users\\me\\.claude\\spares\\spare-aB3dE9', 'chat-3', 'On Windows'), 'c4.json': chatIn('/projects/Elsewhere', 'chat-4', 'In a project') }
  const { clock } = await recordedChat($, on, MAC_RECORDS, { HOME: '/home/me' }, new Map(), others)
  await clock.advance(4000)
  const drawn = await otherRows($)
  for (const title of ['Begun in a spare', 'On Windows', 'In a project', 'Elsewhere']) expect(drawn).toContain(title)
  expect(drawn).not.toContain('spare-')
})

for (const [system, mine, same, other] of [
  ['macOS', '/Users/me/Projects/My Site', '/Users/me/Projects/My Site', '/Users/me/Projects/Garden'],
  ['Windows', 'D:\\Work\\My Site', 'D:/Work/My Site', 'D:\\Work\\Garden'],
] as const)
  test(`an ordinary chat keeps its folder, and only a chat in another one names its own (${system} paths)`, async ($, on) => {
    const files = new Map([['a/o/local_x.json', { mtime: 1, record: { title: 'This chat', originCwd: mine, cwd: mine } }]])
    const { clock, own } = await recordedChat($, on, MAC_RECORDS, { HOME: '/home/me' }, files, { 'c2.json': chatIn(same), 'c3.json': chatIn(other, 'chat-3', 'Planting plan') }, new Set(), mine)
    await clock.advance(4000)
    expect(own()).toMatchObject({ project: mine })
    const drawn = await otherRows($)
    expect(drawn).toContain('Garden')
    expect(drawn).not.toContain('My Site')
  })

test("the app's chat records are found where the Store app keeps them: titles show, and a stopped chat you opened or watched stop leaves", async ($, on) => {
  const clock = mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: 'C:/Users/me', USERPROFILE: 'C:/Users/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x', APPDATA: 'C:/Users/me/AppData/Roaming', LOCALAPPDATA: 'C:/Users/me/AppData/Local' })
  inProject(on)
  const now = Date.now()
  const dir = '/Users/me/AppData/Local/Claude-Data/claude_pkg/claude-code-sessions/acct/org'
  const chat = (session: string, project: string, title: string, finishedAt: number | null) => ({
    session, host: `local_${session}`, project, parent: '', title, busy: finishedAt === null, isStopped: finishedAt !== null, pct: 40,
    line: finishedAt === null ? '2. Render: Frames · 12 / 30 · 40%' : '', updated: finishedAt ?? now, finishedAt,
    segs: [{ name: 'All', fill: 0.4, state: 'running', weight: 10000 }],
  })
  const chats: Record<string, unknown> = {
    'c2.json': chat('chat-2', '/projects/demo', 'Opened after it finished', now - 60_000),
    'c3.json': chat('chat-3', '/projects/demo', 'Watched as it finished', now - 60_000),
    'c4.json': chat('chat-4', '/projects/demo', 'Finished while you were elsewhere', now - 60_000),
    'c5.json': chat('chat-5', '/projects/other', '', null),
    'c6.json': chat('chat-6', '/projects/demo', 'Archived chat', null),
  }
  const record = (title: string, focusedAgo: number, isArchived = false) => ({ title, lastFocusedAt: now - focusedAgo, isArchived })
  const records: Record<string, unknown> = {
    'local_x.json': record('This chat', 10_000),
    'local_chat-2.json': record('Opened after it finished', 30_000),
    'local_chat-3.json': record('Watched as it finished', 300_000),
    'local_chat-4.json': record('Finished while you were elsewhere', 900_000),
    'local_chat-5.json': record('Chat in another folder', 600_000),
    'local_chat-6.json': record('Archived chat', 3_000_000, true),
  }
  const entries = (names: string[], kind: 'file' | 'dir') => names.map(name => ({ name, kind, size: 10, mtimeMs: 1, isLink: false }))
  on('fs.list', (_, e) => {
    const path = pathOf(e)
    if (path.endsWith('/chats')) return { value: entries(Object.keys(chats), 'file') }
    if (path.endsWith('/AppData/Local/Claude-Data')) return { value: entries(['claude_pkg'], 'dir') }
    if (path.endsWith('/claude-code-sessions')) return { value: entries(['acct'], 'dir') }
    if (path.endsWith('/claude-code-sessions/acct')) return { value: entries(['org'], 'dir') }
    if (path === dir) return { value: entries(Object.keys(records), 'file') }
    throw new Error('missing')
  })
  on('fs.exists', (_, e) => {
    const path = pathOf(e)
    return { value: path.endsWith('/Claude-Data/claude_pkg/claude-code-sessions') || path === `${dir}/local_x.json` }
  })
  on('fs.read', (_, e) => {
    const path = pathOf(e)
    const name = path.split('/').pop() ?? ''
    if (path.startsWith(`${dir}/`) && records[name]) return { value: JSON.stringify(records[name]) }
    if (path.includes('/chats/') && chats[name]) return { value: JSON.stringify(chats[name]) }
    throw new Error('missing')
  })
  on('fs.write', () => ({ value: undefined }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await clock.advance(1100)

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'toggle-side' })
  const drawn = await drawnText(ui)
  // Opened after it finished, watched as it finished (no other chat opened between), archived: gone.
  expect(drawn).not.toContain('Opened after it finished')
  expect(drawn).not.toContain('Watched as it finished')
  expect(drawn).not.toContain('Archived chat')
  // Finished while another chat was open (chat-5 was opened after chat-4, before its finish): still shown.
  expect(drawn).toContain('Finished while you were elsewhere')
  // A chat in another project, its title from the app's record, its folder named on its row.
  expect(drawn).toContain('Chat in another folder')
  expect(drawn).toContain('other · 2. Render: Frames')
  await ui.unmount()
})

test("this chat's file holds what an opened beat shows: its parts with their counts, and when it began and ended", async ($, on) => {
  const { clock, stored } = await countedChat($, on)
  const began = Date.now()
  const beats = async () => {
    await clock.advance(1100)
    const file = [...stored].find(([path]) => path.endsWith('/chats/chat-1.json'))
    return JSON.parse(file?.[1] ?? '{}').segs as { name: string; began: number | null; ended: number | null; count: string; parts: unknown[] }[]
  }
  await $.tool.call({ tool: COUNT, point: 1, subs: [{ name: 'Header', total: 4, done: 4, unit: 'edits' }, { name: 'Footer', total: 2, done: 1, unit: 'edits' }, { name: 'Links', total: 3 }] } as never)
  await $.tool.call({ tool: COUNT, point: 2, done: 0, total: 5, unit: 'pages' } as never)
  const [first, second] = await beats()
  expect(first?.parts).toEqual([
    { name: 'Header', fill: 1, state: 'done', count: '4 / 4 edits' },
    { name: 'Footer', fill: 0.5, state: 'running', count: '1 / 2 edits' },
    { name: 'Links', fill: 0, state: 'pending', count: '0 / 3' },
  ])
  expect(Math.abs((first?.began ?? 0) - began) < 60_000).toBe(true)
  expect(first?.ended).toBe(null)
  expect(second).toMatchObject({ began: null, ended: null, count: '0 / 5 pages', parts: [] })
  await $.tool.call({ tool: COUNT, point: 1, subs: [{ name: 'Header', total: 4, done: 4, unit: 'edits' }, { name: 'Footer', total: 2, done: 2, unit: 'edits' }, { name: 'Links', total: 3, done: 3 }] } as never)
  await $.tool.call({ tool: PLAN, scope: 'continuation', items: [{ content: 'Edit the pages', status: 'completed' }, { content: 'Report back', status: 'in_progress' }] })
  // The file is written every 3 s at most, by the system's time (the mocked clock moves only the timers).
  await new Promise<void>(resolve => setTimeout(resolve, 3100))
  const after = await beats()
  expect((after[0]?.ended ?? 0) >= (after[0]?.began ?? 1)).toBe(true)
  expect(after[0]?.parts.length).toBe(3)
})

// 2026-12-28: a list with every point ticked was "done" to the phone and the pill, whatever Claude had asked at its end.
const askedChat = async ($: Engine, on: On, wrap: Record<string, unknown>) => {
  on('prompt.submit', (_, e) => ({ text: (e as { text: string }).text }) as never)
  on('turn.start', (_, e) => ({ turnId: (e as { turnId?: string }).turnId ?? 't' }) as never)
  on('turn.complete', () => ({ text: '' }) as never)
  const { clock, own } = await recordedChat($, on, MAC_RECORDS, { HOME: '/home/me' }, new Map(), {})
  await $.tool.call({ tool: PLAN, advance: true })
  await $.tool.call({ tool: 'mcp__ccd_turn__wrap_up', recap: 'The pages are ready.', ...wrap })
  const state = async () => {
    // (The record is written every 3 s of real time at most.)
    await realWait(3100)
    await clock.advance(1100)
    const { busy, needsInput, isStopped } = own() as { busy?: boolean; needsInput?: boolean; isStopped?: boolean }
    return isStopped ? 'stopped' : needsInput ? 'needs' : busy ? 'works' : 'done'
  }
  const end = (turnId: string, isAborted = false) => $.turn.complete({ answer: 'Ready.', durationMs: 1000, isAborted, turnId, reason: isAborted ? 'aborted' : 'answer' } as never)
  const say = async (kind: string, turnId: string) => {
    await $.prompt.submit({ text: 'Yes', wait: false, origin: { kind } } as never)
    await $.turn.start({ turnId } as never)
  }
  await end('t1')
  return { state, end, say }
}

test('a question at the end of a finished list says the chat needs the person, until they answer', async ($, on) => {
  const { state, end, say } = await askedChat($, on, { ask: 'Push it?' })
  expect(await state()).toBe('needs')
  // A background task's end wakes Claude for a word: the question still stands, during that turn and after it.
  await say('task-notification', 't2')
  expect(await state()).toBe('needs')
  await end('t2')
  expect(await state()).toBe('needs')
  // The answer: Claude works on it, and the chat is done when that turn ends with nothing asked.
  await say('sdk', 't3')
  expect(await state()).toBe('works')
  await end('t3')
  expect(await state()).toBe('done')
})

// 2026-12-29: a chat that only ended with a point open, its question in its text, said "Needs you" for ever. (The app was
// restarted here, with a list that has waited since `waited` ms ago: a test can't move the system's time.)
const restartedChat = async ($: Engine, on: On, waited: number, more: Record<string, unknown> = {}) => {
  const from = Date.now() - waited
  const kept = {
    points: [{ name: 'Look up the pages', state: 'done', started: from - MIN, ended: from }, { name: 'Move the files', state: 'pending', started: null, ended: null }],
    list: { started: from - MIN, estimateMin: null, heldMs: 0 },
    turn: 1, listTurn: 1, phase: 'awaitingReply', phaseAt: from, waitFrom: from, asksFrom: from, finishedAt: null, closedJobs: {}, ...more,
  }
  const clock = mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x' })
  inProject(on)
  const written: Record<string, unknown>[] = []
  on('fs.list', () => ({ value: [] }))
  on('fs.write', (_, e) => {
    if (pathOf(e).endsWith('/chats/chat-1.json')) written.push(JSON.parse(String((e as { text?: unknown }).text)))
    return { value: undefined }
  })
  on('state.get', (_, e, next) => ((e as { key?: string }).key === 'kept' ? ({ value: { value: kept, version: 1 } } as never) : next(e)))
  on('turn.start', (_, e) => ({ turnId: (e as { turnId?: string }).turnId ?? 't' }) as never)
  on('turn.complete', () => ({ text: '' }) as never)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const file = async (wait = 3100) => {
    await realWait(wait)
    await clock.advance(1100)
    return written.at(-1)
  }
  return { file, written }
}

test('points left open ask for 5 minutes in all, then the chat leaves as a stopped one, and is back when Claude works', async ($, on) => {
  const { file } = await restartedChat($, on, 5 * MIN - 2500)
  expect(await file(0)).toMatchObject({ busy: true, needsInput: true })
  expect(await drawnIdle($)).toContain('Move the files')
  // No word of an end: not finished, so nothing green and no message.
  expect(await file()).toMatchObject({ busy: false, needsInput: false, isStopped: true, finishedAt: null })
  expect(await drawnIdle($)).not.toContain('Move the files')
  await $.turn.start({ turnId: 't2' } as never)
  expect(await file()).toMatchObject({ busy: true, needsInput: false, isStopped: false })
  await $.turn.complete({ answer: 'Shall I?', durationMs: 1000, isAborted: false, turnId: 't2', reason: 'answer' } as never)
  expect(await file()).toMatchObject({ busy: true, needsInput: true })
})

test("wrap_up's question over a point left open still needs the person after an hour", async ($, on) => {
  const { file } = await restartedChat($, on, 60 * MIN, { asked: 'open', asksFrom: null })
  await file(0)
  expect(await file()).toMatchObject({ busy: true, needsInput: true })
})

// 2026-12-29: a list with a short count went on saying so after the answer, on the phone and the pill as well.
test('a short count says the chat needs the person until they answer, and no longer once that turn is over', async ($, on) => {
  const { state, end, say } = await askedChat($, on, {})
  await say('sdk', 't2')
  await $.tool.call({ tool: PLAN, scope: 'new_task', items: [{ content: 'Look up the pages', status: 'in_progress' }] })
  await $.tool.call({ tool: 'mcp__pulsewise__count', point: 1, done: 2, total: 3, unit: 'pages' })
  await $.tool.call({ tool: 'mcp__ccd_turn__wrap_up', recap: 'The pages are read.', ask: 'Write the steps?' })
  await end('t2')
  expect(await state()).toBe('needs')
  await say('sdk', 't3')
  expect(await state()).toBe('works')
  await end('t3')
  expect(await state()).toBe('done')
})

test('a finished list with nothing asked is done, and one the person stops after a question is not waiting', async ($, on) => {
  const { state, end, say } = await askedChat($, on, {})
  expect(await state()).toBe('done')
  await say('composer', 't2')
  await $.tool.call({ tool: 'mcp__ccd_turn__wrap_up', recap: 'One thing is open.', blocked: true })
  expect(await state()).toBe('needs')
  await end('t2', true)
  expect(await state()).toBe('done')
})
