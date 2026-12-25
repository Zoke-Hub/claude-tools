// PulseWise · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Holds: the progress helper put in place, and the note of an update not loaded.
// Needs: helpers, hooks/helper.
// Gives: nothing; run with the whole folder (claude plugin test)

import { expect, mock } from 'claude-code/testing'

import { RESTART_TEXT } from '../hooks/helper'
import { inProject, pathOf, PLAN, test } from './helpers'

// The test runner has setTimeout; the type check knows only the engine's names.
declare const setTimeout: (callback: (...args: never[]) => void, ms: number) => unknown

test('the bundled helper is put in ~/.claude/progress when the copy there is older', async ($, on) => {
  mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x' })
  inProject(on)
  const files = new Map<string, string>([['/home/me/.claude/progress/progress.py', 'HELPER_VERSION = 1\n']])
  const writes: string[] = []
  on('fs.read', (_, e) => {
    const path = pathOf(e)
    if (path.endsWith('/progress/progress.py') && !path.startsWith('/home/me/')) return { value: '#!/usr/bin/env python3\nHELPER_VERSION = 2\n' }
    if (/\/progress\/(demo|progress_files|progress_cli)\.py$/.test(path) && !path.startsWith('/home/me/')) return { value: 'part' }
    const known = files.get(path)
    if (known === undefined) throw new Error('missing')
    return { value: known }
  })
  on('fs.exists', (_, e) => ({ value: files.has(pathOf(e)) }))
  on('fs.write', (_, e) => {
    const path = pathOf(e)
    const { text } = e as { text: string }
    writes.push(path)
    files.set(path, text)
    return { value: undefined }
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await new Promise(resolve => setTimeout(resolve, 50))
  // The files progress.py needs are there before it is.
  expect(writes.filter(path => path.endsWith('.py'))).toEqual(['progress_files', 'progress_cli', 'demo', 'progress'].map(name => `/home/me/.claude/progress/${name}.py`))
  expect(files.get('/home/me/.claude/progress/progress.py')).toContain('HELPER_VERSION = 2')
})

test('an up-to-date helper in ~/.claude/progress is left alone', async ($, on) => {
  mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x' })
  inProject(on)
  const files = new Map<string, string>([['/home/me/.claude/progress/progress.py', 'HELPER_VERSION = 2\n']])
  const writes: string[] = []
  on('fs.read', (_, e) => {
    const path = pathOf(e)
    if (path.endsWith('/progress/progress.py') && !path.startsWith('/home/me/')) return { value: '#!/usr/bin/env python3\nHELPER_VERSION = 2\n' }
    if (path.endsWith('/progress/demo.py') && !path.startsWith('/home/me/')) return { value: 'demo' }
    const known = files.get(path)
    if (known === undefined) throw new Error('missing')
    return { value: known }
  })
  on('fs.exists', (_, e) => ({ value: files.has(pathOf(e)) }))
  on('fs.write', (_, e) => {
    const path = pathOf(e)
    const { text } = e as { text: string }
    writes.push(path)
    files.set(path, text)
    return { value: undefined }
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await new Promise(resolve => setTimeout(resolve, 50))
  expect(writes.filter(path => path.includes('/.claude/progress/') && path.endsWith('.py'))).toEqual([])
})

test('an update the running copy did not load is said once: a toast for the person and a note for Claude', async ($, on) => {
  const clock = mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x' })
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  on('fs.list', () => ({ value: [] }))
  on('fs.exists', () => ({ value: false }))
  on('fs.write', () => ({ value: undefined }))
  let hook = 'const copy = 1'
  on('fs.read', (_, e) => {
    const path = pathOf(e)
    if (path.endsWith('/hooks/register.tsx')) return { value: hook }
    if (path.endsWith('/progress/progress.py')) return { value: 'HELPER_VERSION = 9\n' }
    throw new Error('missing')
  })
  const toasts: string[] = []
  on('ui.toast', (_, e) => {
    toasts.push(e.text)
    return { value: undefined }
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Edit the pages', status: 'in_progress' }, { content: 'Report back', status: 'pending' }] })
  // Nothing new on disk: nothing said.
  await clock.advance(120_000)
  expect(toasts).toEqual([])
  // An update this copy never loaded: said once the grace is over, to the person and to Claude.
  hook = 'const copy = 2'
  await clock.advance(120_000)
  expect(toasts).toEqual([RESTART_TEXT])
  expect(JSON.stringify(await $.tool.call({ tool: 'Read', file_path: '/projects/demo/page.html' }))).toContain('PulseWise was updated: restart Claude to load it.')
  await clock.advance(120_000)
  expect(toasts).toEqual([RESTART_TEXT])
})
