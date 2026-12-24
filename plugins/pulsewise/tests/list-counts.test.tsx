// PulseWise · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Holds: Claude's counts and a point's sub-tasks.
// Needs: helpers, hooks/band-segments.
// Gives: nothing; run with the whole folder (claude plugin test)

import { expect, mock } from 'claude-code/testing'

import { pointFill } from '../hooks/band-segments'
import { BAND, COUNT, countedChat, drawnText, ESTIMATE, inProject, openedBeat, PLAN, subsModel, test } from './helpers'

test("Claude's count fills its point and shows in its close-up; an uncounted Claude part is never drawn beside a job", async ($, on) => {
  await countedChat($, on)
  // A background command on point 1 and no count yet: the close-up holds the command alone.
  await $.tool.call({ tool: 'Bash', command: 'python3 build.py', description: 'Build the pages', run_in_background: true })
  let ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'open-p:0' })
  let drawn = await drawnText(ui)
  expect(drawn).toContain('Build the pages ·')
  expect(drawn).not.toContain('Claude · working')
  expect(drawn).not.toContain('no count for Claude')
  await ui.press({ key: 'open-p:0' })
  await ui.unmount()
  // Counted: Claude's part joins, with its count.
  const reply = await $.tool.call({ tool: COUNT, point: 1, done: 2, total: 5, unit: 'edits' })
  expect(JSON.stringify(reply)).toContain('Point 1: 2 / 5 edits.')
  ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'open-p:0' })
  drawn = await drawnText(ui)
  expect(drawn).toContain('Claude · 2 / 5 edits')
  await ui.unmount()
  // A point that doesn't exist is answered plainly.
  expect(JSON.stringify(await $.tool.call({ tool: COUNT, point: 7, done: 1, total: 2 }))).toContain('No point 7: the list has 2')
})

test('sub-tasks counted in one unit that take a while show as a bar under their point, and give the point its count', async ($, on) => {
  await countedChat($, on)
  await $.tool.call({ tool: ESTIMATE, heading: 'Footage rows on V7', minutes: 20, points: [15, 5] })
  const reply = JSON.stringify(
    await $.tool.call({ tool: COUNT, point: 1, subs: [{ name: 'FF6', total: 3, unit: 'clips' }, { name: 'FF7', total: 2, unit: 'clips' }, { name: 'FF8', total: 4, unit: 'clips' }, { name: 'FF9', total: 2, unit: 'clips' }] }),
  )
  expect(reply).toContain('Point 1: 0 / 11 clips over 4 sub-tasks, shown as a bar.')
  await $.tool.call({ tool: COUNT, point: 1, sub: 'FF6', done: 3, total: 3 })
  await $.tool.call({ tool: COUNT, point: 1, sub: 'FF7', done: 2, total: 2 })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  // The heading over the pulse, and under it the row under way; the sub-tasks' bar stays out of sight until the beat
  // is opened.
  let drawn = await drawnText(ui)
  expect(drawn).toContain('Footage rows on V7')
  expect(drawn).toContain('1. Edit the pages: FF8 · 0 / 4 clips')
  expect(drawn).not.toContain('FF6: 3 / 3 clips')
  // Opened: the point's count is its sub-tasks' clips, and its close-up bar is the sub-tasks, each with its own count.
  await ui.press({ key: 'open-p:0' })
  drawn = await drawnText(ui)
  expect(drawn).toContain('5 / 11 clips')
  expect(drawn).toContain('FF6: 3 / 3 clips; FF7: 2 / 2 clips; FF8: 0 / 4 clips; FF9: 0 / 2 clips')
  expect(drawn).not.toContain('Edit the pages: Claude · 5 / 11 clips; FF6')
  await ui.unmount()
})

test('short sub-tasks show as a list with their counts; uncounted ones by name, and beside counted ones are told to be a point of their own', async ($, on) => {
  await countedChat($, on)
  await $.tool.call({ tool: ESTIMATE, minutes: 6, points: [5, 1] })
  const short = JSON.stringify(await $.tool.call({ tool: COUNT, point: 1, subs: [{ name: 'Note 1: title timing', total: 1, unit: 'changes' }, { name: 'Note 2: photo entrance', total: 2, unit: 'changes' }] }))
  expect(short).toContain('Point 1: 0 / 3 changes over 2 sub-tasks, shown as a list.')
  await $.tool.call({ tool: COUNT, point: 1, sub: 'Note 1: title timing', done: 1 })
  let ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  // Closed: only the note under way, under the heading; the list waits for the beat to open.
  expect(await drawnText(ui)).toContain('1. Edit the pages: Note 2: photo entrance · 0 / 2 changes')
  expect(await drawnText(ui)).not.toContain('Note 1: title timing 1 / 1 changes')
  // Opened: the list alone, with no close-up bar for Claude's part beside it.
  await ui.press({ key: 'open-p:0' })
  const listed = await drawnText(ui)
  expect(listed).toContain('Note 1: title timing 1 / 1 changes; Note 2: photo entrance 0 / 2 changes')
  expect(listed).not.toMatch(/Edit the pages \d+%\. /)
  await ui.unmount()
  // A part that can't be counted beside counted ones (a cause being found): it stays in the list, by name.
  const mixed = JSON.stringify(await $.tool.call({ tool: COUNT, point: 1, sub: 'Check the sync by eye', none: true }))
  expect(mixed).toContain('shown as a list.')
  expect(mixed).not.toContain('point of its own')
  // A count in the work's own stages is sent back, for a point and for a sub-task, and nothing is kept.
  expect(JSON.stringify(await $.tool.call({ tool: COUNT, point: 1, done: 1, total: 3, unit: 'steps (fix, test, refreeze)' }))).toContain('counts the work\'s own stages')
  expect(JSON.stringify(await $.tool.call({ tool: COUNT, point: 1, subs: [{ name: 'Refreeze', total: 2, unit: 'steps' }] }))).toContain('counts the work\'s own stages')
  expect(JSON.stringify(await $.tool.call({ tool: COUNT, point: 1, sub: 'Check the sync by eye', none: true }))).not.toContain('Refreeze')
  // Point 2's parts can't be counted at all: names only, and the point counts them as they finish.
  await $.tool.call({ tool: COUNT, point: 2, subs: [{ name: 'Read the render log', none: true }, { name: 'Try a smaller batch', none: true }] })
  const named = JSON.stringify(await $.tool.call({ tool: COUNT, point: 2, sub: 'Read the render log', finished: true }))
  expect(named).toContain('Point 2: 1 / 2 sub-tasks, shown as names.')
  ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'open-p:1' })
  expect(await drawnText(ui)).toContain('Read the render log done; Try a smaller batch')
  await ui.unmount()
})

test('a point that starts with no count is asked for one at once; none: true without a reason is told one is expected', async ($, on) => {
  const clock = mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x' })
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  on('fs.list', () => ({ value: [] }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Build FF6–FF9 in Premiere on V7', status: 'in_progress' }, { content: 'Report back', status: 'pending' }] })
  await clock.advance(50)
  const call = () => $.tool.call({ tool: 'Read', file_path: '/projects/demo/edit.prproj' })
  await call()
  const said = JSON.stringify(await call())
  expect(said).toContain('point 1 \\"Build FF6–FF9 in Premiere on V7\\" has no count yet')
  expect(JSON.stringify(await $.tool.call({ tool: COUNT, point: 1, none: true }))).toContain('say why with why')
})

test('a sub-task name or a heading too long to show whole is sent back, never cut short', async ($, on) => {
  await countedChat($, on)
  const long = 'Place every archival clip for the footage row'
  const reply = JSON.stringify(await $.tool.call({ tool: COUNT, point: 1, subs: [{ name: long, total: 3, unit: 'clips' }, { name: 'FF7', total: 2, unit: 'clips' }] }))
  expect(reply).toContain(`is ${long.length} characters: name sub-tasks in 32 or fewer`)
  expect(reply).toContain('Point 1: 0 / 2 clips.')
  const heading = 'A heading far too long to sit on one line over the pulse of the band'
  expect(JSON.stringify(await $.tool.call({ tool: ESTIMATE, heading, minutes: 5 }))).toContain(`The heading is ${heading.length} characters: send one of 60 or fewer.`)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await drawnText(ui)).not.toContain('A heading far too long')
  await ui.unmount()
})

test('a tick with no total keeps the total the point was last given', async ($, on) => {
  await countedChat($, on)
  expect(JSON.stringify(await $.tool.call({ tool: COUNT, point: 1, done: 0, total: 4, unit: 'files' }))).toContain('Point 1: 0 / 4 files.')
  expect(JSON.stringify(await $.tool.call({ tool: COUNT, point: 1, done: 3 }))).toContain('Point 1: 3 / 4 files.')
})

test('a subs list sent again replaces the old one; a part under way stays until removed', async ($, on) => {
  await countedChat($, on)
  await $.tool.call({ tool: COUNT, point: 1, subs: [{ name: 'Phone page', total: 2, unit: 'files', done: 1 }, { name: 'Helper', total: 1, unit: 'files' }, { name: 'Old name', total: 1, unit: 'files' }] })
  const reply = JSON.stringify(await $.tool.call({ tool: COUNT, point: 1, subs: [{ name: 'Helper', total: 1, unit: 'files' }, { name: 'New name', total: 1, unit: 'files' }] }))
  expect(reply).toContain('\\"Old name\\" gone')
  expect(reply).toContain('Kept \\"Phone page\\" (already under way)')
  expect(reply).toContain('Point 1: 1 / 4 files over 3 sub-tasks')
  const removed = JSON.stringify(await $.tool.call({ tool: COUNT, point: 1, sub: 'Phone page', remove: true }))
  expect(removed).toContain('Removed \\"Phone page\\".')
  expect(removed).toContain('Point 1: 0 / 2 files over 2 sub-tasks')
})

test('a part named with a code in it is removed by the name Claude sent (kept with "[code]" in its place)', async ($, on) => {
  await countedChat($, on)
  await $.tool.call({ tool: COUNT, point: 1, subs: [{ name: 'Upload --owner-code abc123', total: 1, unit: 'uploads' }, { name: 'Helper', total: 1, unit: 'uploads' }] })
  const removed = JSON.stringify(await $.tool.call({ tool: COUNT, point: 1, sub: 'Upload --owner-code abc123', remove: true }))
  expect(removed).toContain('Removed')
  expect(removed).toContain('Point 1: 0 / 1 uploads.')
})

test('sub-tasks in different units are counted as sub-tasks done, said once', async ($, on) => {
  await countedChat($, on)
  const reply = JSON.stringify(await $.tool.call({ tool: COUNT, point: 1, subs: [{ name: 'Captions', total: 12, unit: 'lines' }, { name: 'Export', total: 1, unit: 'files', done: 1 }] }))
  expect(reply).toContain('Point 1: 1 / 2 sub-tasks, shown as a list.')
})

test('a sub-task added midway goes before those not started; sending them all again sets the order', async ($, on) => {
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Test and install', status: 'in_progress' }] })
  await $.tool.call({ tool: COUNT, point: 1, subs: [{ name: 'Voice tests', total: 4, unit: 'suites', done: 4 }, { name: 'Install on this PC', total: 1, unit: 'installs' }] })
  await $.tool.call({ tool: COUNT, point: 1, sub: 'Rerun the two that failed', total: 2, unit: 'suites' })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'open-p:0' })
  const listed = await drawnText(ui)
  expect(listed.indexOf('Rerun the two that failed')).toBeLessThan(listed.indexOf('Install on this PC'))
  await $.tool.call({ tool: COUNT, point: 1, subs: [{ name: 'Voice tests' }, { name: 'Install on this PC' }, { name: 'Rerun the two that failed' }] })
  const resent = await drawnText(ui)
  expect(resent.indexOf('Install on this PC')).toBeLessThan(resent.indexOf('Rerun the two that failed'))
  await ui.unmount()
})

// The Mac's trailer round (2026-12-02): unplanned work, a long foreground encode, a stalled part, a code in the request
// and the commands, and an update the running copy never loaded.

test('work found midway goes in as a new part of its point, before the parts not started; the count tool says so', async ($, on) => {
  on('prompt.context', (_, e) => ({ blocks: e.blocks }))
  await countedChat($, on)
  await $.tool.call({ tool: COUNT, point: 1, subs: [{ name: 'Joins checked', total: 1, done: 1, unit: 'checks' }, { name: 'r02 rendered', total: 1, done: 1, unit: 'checks' }, { name: 'Round posted', total: 1, unit: 'checks' }] })
  const reply = JSON.stringify(await $.tool.call({ tool: COUNT, point: 1, sub: 'r02 re-encode', total: 1, unit: 'checks' }))
  expect(reply).toContain('Point 1: 2 / 4 checks')
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'open-p:0' })
  const drawn = await drawnText(ui)
  expect(drawn.indexOf('r02 re-encode')).toBeGreaterThan(-1)
  expect(drawn.indexOf('r02 re-encode')).toBeLessThan(drawn.indexOf('Round posted'))
  await ui.unmount()
  // The count tool and the aims say it in one plain line.
  const block = (await $.prompt.context({ blocks: [] })).blocks.find(b => b.name === 'pulsewise')
  expect(block?.text).toContain("Work you didn't plan (a retry, a re-encode, a format fix, an extra upload) goes on as a new part with its count before it runs.")
})

test("sub-tasks weigh by Claude's minutes for them: mixed given and missing, none given, an old list", async ($, on) => {
  const done = { name: 'Test the path', done: 4, total: 4, unit: 'checks', at: 0 }
  const open = { name: 'Apply the fix', done: 0, total: 1, unit: 'edits', at: 0 }
  const count = { done: 1, total: 2, unit: 'sub-tasks', at: 0, call: 1, peak: 1 }
  const fill = (subs: Record<string, unknown>[]) => {
    const { t0, m } = subsModel(subs)
    ;(m as { points: Record<string, unknown>[] }).points[0]!.count = count
    return Math.round(pointFill(m, 0, t0 + 60_000) * 100)
  }
  // Weighted: 3 minutes done of 4.
  expect(fill([{ ...done, min: 3 }, { ...open, min: 1 }])).toBe(75)
  // Mixed: one without minutes takes the given ones' average (4), so 6 done of 6 + 4 + 2 (equal shares would be 33%).
  expect(fill([{ ...done, min: 6 }, { ...open }, { ...open, name: 'Check it', min: 2 }])).toBe(50)
  // None given, and a list saved before minutes existed: each part an equal share, as before.
  expect(fill([done, open])).toBe(50)

  // Through the count tool: min on a list and on one part, kept when a part is counted again without it.
  await countedChat($, on)
  await $.tool.call({ tool: COUNT, point: 1, subs: [{ name: 'Test the path', total: 4, unit: 'checks', min: 3 }, { name: 'Apply the fix', total: 1, unit: 'edits', min: 1 }] })
  await $.tool.call({ tool: COUNT, point: 1, sub: 'Test the path', done: 4 })
  expect(await openedBeat($)).toMatch(/75%/)
  await $.tool.call({ tool: COUNT, point: 1, sub: 'Apply the fix', min: 3 })
  expect(await openedBeat($)).toMatch(/50%/)
})
