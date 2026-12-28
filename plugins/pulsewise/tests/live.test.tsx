// PulseWise · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Holds: starting PulseWise Live as a pulse starts: only where it is set up, not running, and not quit by the person.
// Needs: helpers.
// Gives: nothing; run with the whole folder (claude plugin test)

import type { On } from 'claude-code'
import { expect, mock } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import { inProject, pathOf, PLAN, ran, test } from './helpers'

const EXE = '/.claude/apps/PulseWise Live/PulseWise Live.exe'

/** A computer with Live set up or not, running or not, and quit at `quitAt` or never; `starts()` are the commands that started it. */
const computer = (on: On, o: { isWindows?: boolean; isSetUp?: boolean; isRunning?: boolean; quitAt?: number } = {}) => {
  const { isWindows = true, isSetUp = true } = o
  const state = { isRunning: o.isRunning ?? false, quitAt: o.quitAt }
  const runs: string[][] = []
  const asked: string[] = []
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x', ...(isWindows ? { APPDATA: 'C:/Users/me/AppData/Roaming' } : {}) })
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  on('fs.list', () => ({ value: [] }))
  on('fs.stat', (_, e) => {
    if (!pathOf(e).endsWith(EXE) || !isSetUp) throw new Error('missing')
    return { value: { kind: 'file', size: 10, mtimeMs: 1, isLink: false } }
  })
  on('fs.read', (_, e) => {
    if (!pathOf(e).endsWith('/live-quit.json') || state.quitAt === undefined) throw new Error('missing')
    return { value: JSON.stringify({ at: state.quitAt }) }
  })
  on('fs.write', (_, e) => {
    if (pathOf(e).endsWith('/live-asked.json')) asked.push(String((e as { text?: unknown }).text))
    return { value: undefined }
  })
  on('process.run', (_, e) => {
    const { argv } = e as { argv: string[] }
    runs.push(argv)
    if (argv[0] === 'tasklist') return ran(state.isRunning ? '"PulseWise Live.exe","77","Console","1","50,000 K"' : 'INFO: No tasks are running which match the specified criteria.')
    return ran('', argv[0]?.endsWith('pgrep') && !state.isRunning ? 1 : 0)
  })
  return { state, asked, starts: () => runs.filter(argv => argv[0] === 'explorer.exe' || argv[0] === '/usr/bin/open') }
}

const items = (first: string, second: string) => [{ content: 'Render the intro', status: first }, { content: 'Check it', status: second }]

/** A chat whose list goes on; `pulse` sends it as it stands and lets the checks see it. */
const chat = async ($: Engine, on: On) => {
  const clock = mock.clock(on, { now: Date.now() })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  return async (first: string, second = 'pending') => {
    await $.tool.call({ tool: PLAN, scope: 'first_task', items: items(first, second) })
    await clock.advance(1100)
  }
}

test('a pulse that starts brings PulseWise Live up once, as a program of its own', async ($, on) => {
  const { starts, asked } = computer(on)
  const pulse = await chat($, on)
  expect(starts()).toEqual([])
  await pulse('in_progress')
  await pulse('completed', 'in_progress')
  expect(starts()).toEqual([['explorer.exe', '\\home\\me\\.claude\\apps\\PulseWise Live\\PulseWise Live.exe']])
  // The note by which Live knows that a pulse asked, and when.
  expect(asked).toHaveLength(1)
  expect(Math.abs(Date.now() - (JSON.parse(asked[0] ?? '{}') as { at: number }).at)).toBeLessThan(10_000)
})

test('on a Mac the system opens it by its id, behind what is in front', async ($, on) => {
  const { starts } = computer(on, { isWindows: false })
  await (await chat($, on))('in_progress')
  expect(starts()).toEqual([['/usr/bin/open', '-g', '-b', 'com.zoke.pulsewiselive']])
})

test('where PulseWise Live is not set up, nothing is started or written', async ($, on) => {
  const { starts, asked } = computer(on, { isSetUp: false })
  await (await chat($, on))('in_progress')
  expect([starts(), asked]).toEqual([[], []])
})

test('a PulseWise Live that runs is left alone', async ($, on) => {
  const { starts, asked } = computer(on, { isRunning: true })
  await (await chat($, on))('in_progress')
  expect([starts(), asked]).toEqual([[], []])
})

test('quit by the person since this chat began, no pulse brings it back', async ($, on) => {
  const { starts } = computer(on, { quitAt: Date.now() + 60_000 })
  await (await chat($, on))('in_progress')
  expect(starts()).toEqual([])
})

test('quit before this chat began, Live is asked: it knows whether Claude was restarted since', async ($, on) => {
  const { starts } = computer(on, { quitAt: Date.now() - 60_000 })
  await (await chat($, on))('in_progress')
  expect(starts()).toHaveLength(1)
})
