// PulseWise · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Holds: what Claude reads: the standing text, the notes with a new list, the reminders.
// Needs: helpers.
// Gives: nothing; run with the whole folder (claude plugin test)

import { expect } from 'claude-code/testing'

import { COUNT, countedChat, ESTIMATE, inProject, organisedChat, PLAN, SIX, test } from './helpers'

test('by default a new task list carries the parallel-planning note for Claude; added points get a short one; status updates none', async ($, on) => {
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const items = [
    { content: 'Find the images', status: 'in_progress' },
    { content: 'Cut the video', status: 'pending' },
    { content: 'Review both', status: 'pending' },
  ]
  const first = await $.tool.call({ tool: PLAN, scope: 'first_task', items })
  expect(JSON.stringify(first)).toContain('this task list is new')
  // The rule itself is in the standing text, once per conversation; the list's note only points to it.
  expect(JSON.stringify(first)).not.toContain('cheaper-agents.md')
  const again = await $.tool.call({ tool: PLAN, scope: 'continuation', items: items.map((item, i) => (i === 0 ? { ...item, status: 'completed' } : item)) })
  expect(JSON.stringify(again)).not.toContain('this task list is new')
  const advanced = await $.tool.call({ tool: PLAN, advance: true })
  expect(JSON.stringify(advanced)).not.toContain('this task list is new')
  // The same list with one point added is still that list: no new-list note, but the added point gets its own check.
  const grown = await $.tool.call({ tool: PLAN, scope: 'continuation', items: [...items.map((item, i) => (i === 0 ? { ...item, status: 'completed' } : item)), { content: 'Post the result', status: 'pending' }] })
  expect(JSON.stringify(grown)).not.toContain('this task list is new')
  expect(JSON.stringify(grown)).toContain('a point was added to this task list')
  expect(JSON.stringify(grown)).toContain('Post the result')
  // Only statuses changing: no note at all.
  const ticked = await $.tool.call({ tool: PLAN, scope: 'continuation', items: [...items.map(item => ({ ...item, status: 'completed' })), { content: 'Post the result', status: 'in_progress' }] })
  expect(JSON.stringify(ticked)).not.toContain('PulseWise (the progress bar)')
  const single = await $.tool.call({ tool: PLAN, scope: 'new_task', items: [{ content: 'Answer the question', status: 'in_progress' }] })
  expect(JSON.stringify(single)).not.toContain('this task list is new')
})

test('with side-by-side planning turned off, a new list or added points carry no note', { options: { sideBySide: false } }, async ($, on) => {
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const items = [
    { content: 'Find the images', status: 'in_progress' },
    { content: 'Cut the video', status: 'pending' },
  ]
  const first = await $.tool.call({ tool: PLAN, scope: 'first_task', items })
  expect(JSON.stringify(first)).not.toContain('PulseWise (the progress bar)')
  const grown = await $.tool.call({ tool: PLAN, scope: 'continuation', items: [...items, { content: 'Post the result', status: 'pending' }] })
  expect(JSON.stringify(grown)).not.toContain('PulseWise (the progress bar)')
})

test('Claude is told once per conversation how long jobs get a bar, whatever the setting', async ($, on) => {
  on('prompt.context', (_, e) => ({ blocks: e.blocks }))
  const { blocks } = await $.prompt.context({ blocks: [] })
  const block = blocks.find(one => one.name === 'pulsewise')
  expect(block?.text).toContain('~/.claude/progress/progress.py')
  expect(block?.text).toContain('run --name')
  expect(block?.text).toContain('--redoes')
  // The side-by-side rule, with the cheaper-model rules bundled in the plugin.
  expect(block?.text).toContain('- Side by side:')
  expect(block?.text).toContain('/progress/cheaper-agents.md')
  expect(block?.text).not.toContain('~/.claude/progress/cheaper-agents.md')
})

test('with side-by-side planning turned off, the standing text leaves its rule out', { options: { sideBySide: false } }, async ($, on) => {
  on('prompt.context', (_, e) => ({ blocks: e.blocks }))
  const { blocks } = await $.prompt.context({ blocks: [] })
  expect(blocks.find(one => one.name === 'pulsewise')?.text).not.toContain('- Side by side:')
})

test("a new list's points still without parts are asked for them once, after a call or two, with the count tool", async ($, on) => {
  await countedChat($, on)
  await $.tool.call({ tool: PLAN, scope: 'new_task', items: SIX.map((content, i) => ({ content, status: i === 0 ? 'in_progress' : 'pending' })) })
  await $.tool.call({ tool: COUNT, point: 1, done: 0, total: 3, unit: 'notes' })
  await $.tool.call({ tool: COUNT, point: 3, done: 0, total: 5, unit: 'edits' })
  const call = () => $.tool.call({ tool: 'Read', file_path: '/projects/demo/page.html' })
  const said: string[] = []
  for (let i = 0; i < 4; i += 1) said.push(JSON.stringify(await call()))
  // The first call may go out in the same message as the list; the second gets the ask, naming only the bare points.
  expect(said[0]).not.toContain('no parts yet')
  expect(said[1]).toContain("this list's points 2, 4, 5 and 6 have no parts yet")
  expect(said[1]).toContain('mcp__pulsewise__count')
  expect(said[1]).toContain('stay still until each point is in progress')
  // Once per list.
  expect(said.slice(2).join('')).not.toContain('no parts yet')
})

test('a new list laid out in full, or a short one, is never asked for its parts', async ($, on) => {
  await countedChat($, on)
  const call = () => $.tool.call({ tool: 'Read', file_path: '/projects/demo/page.html' })
  // countedChat's two-point list: too short to ask.
  let said = ''
  for (let i = 0; i < 3; i += 1) said += JSON.stringify(await call())
  expect(said).not.toContain('no parts yet')
  await $.tool.call({ tool: PLAN, scope: 'new_task', items: SIX.map((content, i) => ({ content, status: i === 0 ? 'in_progress' : 'pending' })) })
  for (let n = 1; n <= 6; n += 1) await $.tool.call({ tool: COUNT, point: n, done: 0, total: n + 1, unit: 'edits' })
  said = ''
  for (let i = 0; i < 3; i += 1) said += JSON.stringify(await call())
  expect(said).not.toContain('no parts yet')
})

test("what Claude reads asks for every point's parts with the list, sized in the pieces each finishes", async ($, on) => {
  inProject(on)
  on('prompt.context', (_, e) => ({ blocks: e.blocks }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const block = (await $.prompt.context({ blocks: [] })).blocks.find(b => b.name === 'pulsewise')
  expect(block?.text).toContain("With the list, lay out every point's parts at once")
  expect(block?.text).toContain('never "1 file" for a file that takes many edits')
  expect(block?.text).toContain("every point's parts with the list")
  expect(block?.text).not.toContain('As a point starts')
})

test('a point started with no count is asked for one at once, a stale count after 8 calls; none: true stops it', async ($, on) => {
  await countedChat($, on)
  const call = () => $.tool.call({ tool: 'Read', file_path: '/projects/demo/page.html' })
  const said: string[] = []
  for (let i = 0; i < 2; i += 1) said.push(JSON.stringify(await call()))
  // The first call may go out in the same message as the tick; the second gets the ask.
  expect(said[0]).not.toContain('PulseWise:')
  expect(said[1]).toContain('has no count yet')
  expect(said[1]).toContain('Edit the pages')
  expect(said[1]).toContain('mcp__pulsewise__count')
  // Not again straight away.
  expect(JSON.stringify(await call())).not.toContain('PulseWise:')
  // Counted, then 8 more calls without a new count: reminded of the last one.
  await $.tool.call({ tool: COUNT, point: 1, done: 2, total: 5, unit: 'edits' })
  let last = ''
  for (let i = 0; i < 8; i += 1) last = JSON.stringify(await call())
  expect(last).toContain('was last counted 2 / 5 edits, 8 calls ago')
  // A point that can't be counted is left alone for a good while (then asked once for the parts its cause gave it).
  await $.tool.call({ tool: COUNT, point: 1, none: true })
  const after: string[] = []
  for (let i = 0; i < 15; i += 1) after.push(JSON.stringify(await call()))
  expect(after.some(text => text.includes('PulseWise:'))).toBe(false)
})

test('what Claude reads opens with the four aims, and the count tool counts the things worked on, never steps', async ($, on) => {
  inProject(on)
  on('prompt.context', (_, e) => ({ blocks: e.blocks }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const block = (await $.prompt.context({ blocks: [] })).blocks.find(b => b.name === 'pulsewise')
  for (const words of ['What the bar is for', '1. The whole plan at once', '2. Each piece of work once, in real units', '3. The truth about now', '4. The plan stays current', 'One point per job', 'name it as that part, and it fills it', 'again after every follow-up message', 'one progress job per point']) {
    expect(block?.text).toContain(words)
  }
  expect(block?.text).toContain('A new list goes to a small model')
})

test('a point marked as not counted is asked again after a while, for the parts it has once its cause is found', { options: { organiseLists: false } }, async ($, on) => {
  await organisedChat($, on)
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Fix the stuck Down key', status: 'in_progress' }, { content: 'Run full retest', status: 'pending' }] })
  const none = JSON.stringify(await $.tool.call({ tool: COUNT, point: 1, none: true, why: 'tracking down why Down stays stuck' }))
  expect(none).toContain('lay out its parts (the code read, the cause by name, the fix, its tests)')
  const said: string[] = []
  for (let i = 0; i < 18; i++) said.push(JSON.stringify(await $.tool.call({ tool: 'Read', file_path: `/projects/demo/f${i}.js` })))
  const asks = said.filter(one => one.includes('has had no count for'))
  expect(asks.length).toBe(1)
  expect(asks[0]).toContain('once its cause is found, lay out what is left as parts')
})

test('a long foreground command not run through the helper is pointed at it once per list, with the line to use', async ($, on) => {
  await countedChat($, on, command => (command.startsWith('ffmpeg') || command.includes('progress.py') ? 40_000 : 0))
  const ffmpeg = () => $.tool.call({ tool: 'Bash', command: 'ffmpeg -i r02.mp4 -c:v libx264 -b:v 2M r02-small.mp4', description: 'Re-encode r02 under the limit' })
  const first = JSON.stringify(await ffmpeg())
  expect(first).toContain('\\"Re-encode r02 under the limit\\" ran 40 s in the foreground')
  expect(first).toContain('progress.py run --name \\"<what it does>\\" --point 1 -- <command>')
  // Once per list: the second encode is not told again.
  expect(JSON.stringify(await ffmpeg())).not.toContain('in the foreground')
  // One through the helper is never told, and a quick command never is.
  await $.tool.call({ tool: PLAN, scope: 'continuation', items: [{ content: 'Post the round', status: 'in_progress' }, { content: 'Close the notes', status: 'pending' }] })
  const helped = JSON.stringify(await $.tool.call({ tool: 'Bash', command: 'python progress.py run --name "Encode" --point 1 -- ffmpeg -i a.mp4 b.mp4', description: 'Encode' }))
  expect(helped).not.toContain('in the foreground')
  expect(JSON.stringify(await $.tool.call({ tool: 'Bash', command: 'ls', description: 'List files' }))).not.toContain('in the foreground')
})

test('a list sent with its heading is not asked for one; a short list without one is, once', async ($, on) => {
  await countedChat($, on)
  const step = async () => JSON.stringify(await $.tool.call({ tool: 'Read', file_path: '/projects/demo/page.html' }))
  await step()
  const ask = await step()
  expect(ask).toContain('no heading yet')
  expect(ask).not.toContain('clock time')
  await $.tool.call({ tool: PLAN, scope: 'new_task', items: [{ content: 'Sort the photos', status: 'in_progress' }, { content: 'Export the book', status: 'pending' }] })
  await $.tool.call({ tool: ESTIMATE, heading: 'Photo book' })
  const said = [await step(), await step(), await step()]
  expect(said.some(text => text.includes('no heading yet'))).toBe(false)
})

test('calls Claude sends together count as one towards a reminder', async ($, on) => {
  on('turn.step', async function* (_, e) {
    return { turnId: e.turnId, index: e.index, answer: '', toolUses: [], stopReason: 'end_turn', usage: null } as never
  })
  await countedChat($, on)
  await $.tool.call({ tool: ESTIMATE, heading: 'Round two' })
  const call = async () => JSON.stringify(await $.tool.call({ tool: 'Read', file_path: '/projects/demo/page.html' }))
  const request = async (index: number) => {
    for await (const _ of $.turn.step({ turnId: 't1', index } as never)) void _
    return [await call(), await call(), await call()]
  }
  await $.tool.call({ tool: COUNT, point: 1, subs: [{ name: 'Joins checked', total: 1, unit: 'checks' }, { name: 'Round posted', total: 1, unit: 'checks' }] })
  const said: string[] = []
  for (let i = 0; i < 5; i += 1) said.push(...(await request(i)))
  // Fifteen calls, five requests: nothing is said yet; the sixth request is the sixth.
  expect(said.some(text => text.includes("hasn't moved"))).toBe(false)
  expect((await request(5)).join('')).toContain("hasn't moved for 6 of your calls")
})

test('a part that has not moved for six calls while work goes on is asked about once', async ($, on) => {
  await countedChat($, on)
  const call = () => $.tool.call({ tool: 'Read', file_path: '/projects/demo/page.html' })
  await $.tool.call({ tool: COUNT, point: 1, subs: [{ name: 'Joins checked', total: 1, done: 1, unit: 'checks' }, { name: 'Round posted', total: 1, unit: 'checks' }] })
  const said: string[] = []
  for (let i = 0; i < 6; i += 1) said.push(JSON.stringify(await call()))
  expect(said.slice(0, 5).some(text => text.includes("hasn't moved"))).toBe(false)
  expect(said[5]).toContain("its part \\\"Round posted\\\" hasn't moved for 6 of your calls")
  expect(said[5]).toContain('{point: 1, sub: \\"<what it is>\\", total, unit}')
  // Once per stall: the same count sent again is no move, and is not asked about again.
  await $.tool.call({ tool: COUNT, point: 1, sub: 'Round posted', done: 0 })
  const after: string[] = []
  for (let i = 0; i < 7; i += 1) after.push(JSON.stringify(await call()))
  expect(after.some(text => text.includes("hasn't moved"))).toBe(false)
})
