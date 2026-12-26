// PulseWise · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Holds: the band as drawn and pressed: when it shows, the readout, hover boxes, chevrons, folding, scrolling.
// Needs: helpers.
// Gives: nothing; run with the whole folder (claude plugin test)

import type { On } from 'claude-code'
import { expect, mock } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import { BAND, COUNT, countedChat, drawnText, ESTIMATE, inProject, notification, pathOf, PLAN, test, windowsJob } from './helpers'
import type { DrawnNode } from './helpers'

test('the band follows the task list and its background work, on desktop and terminal', async ($, on) => {
  inProject(on)
  on('tool.call', (_, e) =>
    e.tool === 'Bash' && (e as { run_in_background?: boolean }).run_in_background
      ? { result: { stdout: '', stderr: '', interrupted: false, backgroundTaskId: 'bg1' } }
      : { result: {} },
  )

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({
    tool: PLAN,
    scope: 'first_task',
    items: [
      { content: 'Read the new notes', status: 'in_progress' },
      { content: 'Make the changes', status: 'pending' },
      { content: 'Post and close', status: 'pending' },
    ],
  })
  await $.tool.call({ tool: PLAN, advance: true })
  await $.tool.call({ tool: 'Bash', command: 'python3 render.py', description: 'Render frames', run_in_background: true })

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface })
    expect(await drawnText(ui)).toContain('%')
    expect(await ui.find({ key: 'open-p:1' })).toBeDefined()
    await ui.press({ key: 'open-p:1' })
    if (surface === 'desktop') {
      // Each job shows once: point 2's close-up holds its job, which leaves the Tracks list while it is open.
      expect(await ui.find({ key: 'hover-hd0' })).toBeDefined()
      expect(await drawnText(ui)).not.toContain('Tracks')
      expect(await ui.find({ key: 'nudge' })).toBeDefined()
      // The name and credit sit small at the right end of the button row.
      expect(await drawnText(ui)).toContain('PulseWise · by Zoke')
      // Short button labels, each explained in its own hover box.
      expect(await drawnText(ui)).toContain('"label":"Nudge"')
      expect(await drawnText(ui)).toContain('Ask Claude to update the list')
      // A press confirms on the button itself ("Nudged ✓"), with no toast.
      await ui.press({ key: 'nudge' })
      expect(await drawnText(ui)).toContain('"label":"Nudged ✓"')
    }
    await ui.press({ key: 'open-p:1' })
    await ui.unmount()
  }

  // The background command ends: its notification marks it done. The last point runs (wrap_up ticks only points that ran).
  await $.session.append(notification('bg1'))
  await $.tool.call({ tool: PLAN, advance: true })
  await $.tool.call({ tool: 'mcp__ccd_turn__wrap_up', recap: 'done' })

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await drawnText(ui)).toContain('Progress 100%')
  expect(await ui.find({ key: 'toggle-done' })).toBeDefined()
  // The whole pill takes a press (2026-12-07: a press on the chevron did nothing, and only the text took one): a click
  // area the pill's size lies over the chevron picture and the button, the keyed box's last child.
  const doneBox = JSON.stringify(await ui.find({ key: 'b-done' }))
  expect(doneBox.lastIndexOf('"press-done"')).toBeGreaterThan(doneBox.lastIndexOf('"toggle-done"'))
  expect(doneBox.lastIndexOf('"press-done"')).toBeGreaterThan(doneBox.indexOf('"source"'))
  // The press area's label is no-break spaces as wide as the pill, worked out from the pill's own width: for a
  // "Done · <one digit>" pill, 18 of them (measured 2026-12-07: an 87 px pill matched 18).
  const pressText = JSON.stringify(await ui.find({ key: 'press-done' }))
  const doneDigits = /Done · (\d+)/.exec(doneBox)?.[1] ?? ''
  expect(doneDigits.length).toBe(1)
  expect(pressText).toContain(`"label":"${' '.repeat(18)}"`)
  await ui.press({ key: 'press-done' })
  expect(await drawnText(ui)).toContain('Render frames')
  await ui.unmount()
})

test('with nothing running the band stays empty', async ($, on) => {
  inProject(on)
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect((await ui.find({ type: 'Text', text: /engine/ }))?.text).toBe('engine')
  await ui.unmount()
})

test('the readout shows only for a beat you open, and its \u00d7 closes it', async ($, on) => {
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Plan the cut', status: 'completed' }, { content: 'Build the timeline', status: 'in_progress' }, { content: 'Send it', status: 'pending' }] })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop', isWorking: true } as never)
  // Nothing opened: no readout (no ×), only the line saying what runs now, and the whole list's % at the right end.
  expect(await drawnText(ui)).toContain('"alt":"2. Build the timeline')
  expect(await ui.find({ key: 'close-detail' })).toBeUndefined()
  await ui.press({ key: 'open-p:0' })
  let drawn = await drawnText(ui)
  // The readout's own text (its picture's alt): the opened beat, its status and its own %.
  expect(drawn).toContain('"alt":"1. Plan the cut: done')
  expect(drawn).toContain('. 100%"')
  await ui.press({ key: 'close-detail' })
  // Closed again: the readout goes.
  drawn = await drawnText(ui)
  expect(drawn).not.toContain('"alt":"1. Plan the cut')
  expect(await ui.find({ key: 'close-detail' })).toBeUndefined()
  await ui.unmount()
})

test('Claude working after every point is ticked keeps this chat\'s pulse up', async ($, on) => {
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Find the pictures', status: 'completed' }, { content: 'Download them', status: 'completed' }] })
  // Long after the list finished, Claude runs a long command in the foreground.
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop', isWorking: true } as never)
  expect(await ui.find({ key: 'open-p:1' })).toBeDefined()
  expect(await ui.find({ key: 'nudge' })).toBeDefined()
  await ui.unmount()
})

test('a new pulse starts with every beat folded, whatever was open before', async ($, on) => {
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Plan the cut', status: 'in_progress' }, { content: 'Review', status: 'pending' }] })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'open-p:1' })
  expect(await ui.find({ key: 'close-detail' })).toBeDefined()
  // A new list: nothing opened.
  await $.tool.call({ tool: PLAN, scope: 'new_task', items: [{ content: 'Find the pictures', status: 'in_progress' }, { content: 'Write the sheet', status: 'pending' }] })
  expect(await ui.find({ key: 'close-detail' })).toBeUndefined()
  await ui.unmount()
})

test('the end of Claude\'s turn asks the app to draw the band again', async ($, on) => {
  let asked = 0
  on('ui.invalidate', () => {
    asked += 1
    return { value: undefined }
  })
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  on('turn.start', (_, e) => ({ turnId: (e as { turnId?: string }).turnId ?? 't' }) as never)
  on('turn.complete', () => ({ text: '' }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.turn.start({ turnId: 't1' } as never)
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Plan the cut', status: 'completed' }] })
  const before = asked
  await $.turn.complete({ answer: 'done', durationMs: 1000, isAborted: false, turnId: 't1', reason: 'answer' } as never)
  expect(asked).toBeGreaterThan(before)
})

test('an opened point that finishes hands over to the next running point', async ($, on) => {
  const clock = mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x' })
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({
    tool: PLAN,
    scope: 'first_task',
    items: [
      { content: 'First step', status: 'in_progress' },
      { content: 'Second step', status: 'pending' },
      { content: 'Third step', status: 'pending' },
    ],
  })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'open-p:0' })
  expect(await ui.find({ key: 'close-detail' })).toBeDefined()
  expect(await drawnText(ui)).toContain('"alt":"First step ')
  await ui.unmount()

  await $.tool.call({ tool: PLAN, advance: true })
  await clock.advance(1100)

  const after = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await drawnText(after)).toContain('"alt":"Second step ')
  await after.unmount()
})

test('the opened bar and each job bar get click areas; a hover box shows only where a name is cut', async ($, on) => {
  inProject(on)
  let next = 0
  on('tool.call', (_, e) =>
    e.tool === 'Bash' ? { result: { stdout: '', stderr: '', interrupted: false, backgroundTaskId: `bg${++next}` } } : { result: {} },
  )
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const LONG = 'Answer the questions and explain every choice made in the images, the video and the review, one by one'
  await $.tool.call({
    tool: PLAN,
    scope: 'first_task',
    items: [{ content: 'Images and video', status: 'in_progress' }, { content: 'Review', status: 'pending' }, { content: LONG, status: 'pending' }],
  })
  await $.tool.call({ tool: 'Bash', command: 'cut pieces', description: 'Cut out the pieces', run_in_background: true })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  // Opening point 1 moves its job into its close-up: the job is not repeated as a track.
  await ui.press({ key: 'open-p:0' })
  let drawn = await drawnText(ui)
  expect(await ui.find({ key: 'hover-hd0' })).toBeDefined()
  expect(await ui.find({ key: 'press-hl0-0' })).toBeUndefined()
  // A hover box is plain text inside its segment's own click area (the app shows a hover only there), and only where
  // the label under the segment is cut: the long, quick last point gets one, a label that fits does not, and a
  // one-part job bar (its title and line already say it all) does not.
  expect(drawn).toContain('"3. Answer the questions and explain every choice')
  // A name that fits under its beat gets no hover box; a cut one does.
  expect(drawn).not.toContain('["1. Images and video"]')
  expect(drawn).not.toContain('"scope"')
  // Point 2 is another beat: point 1's job is back among the tracks, each track segment holding a button.
  await ui.press({ key: 'open-p:1' })
  drawn = await drawnText(ui)
  expect(drawn).toContain('Tracks')
  expect(await ui.find({ key: 'press-hl0-0' })).toBeDefined()
  expect(await ui.find({ key: 'hover-hd0' })).toBeDefined()
  // Clicking the track opens its beat, which takes the job into its close-up again.
  await ui.press({ key: 'press-hl0-0' })
  expect(await ui.find({ key: 'press-hl0-0' })).toBeUndefined()
  expect(await drawnText(ui)).not.toContain('Tracks')
  await ui.unmount()
})

test('a hover box follows the pointer alone: the app is given none it would keep up as a pop-up card', async ($, on) => {
  type Node = { type?: string; props?: Record<string, unknown>; hover?: Record<string, unknown>; children?: Node[] }
  inProject(on)
  let next = 0
  on('tool.call', (_, e) =>
    e.tool === 'Bash' ? { result: { stdout: '', stderr: '', interrupted: false, backgroundTaskId: `bg${++next}` } } : { result: {} },
  )
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const LONG = 'Answer the questions and explain every choice made in the images, the video and the review, one by one'
  await $.tool.call({
    tool: PLAN,
    scope: 'first_task',
    items: [{ content: 'Images and video', status: 'in_progress' }, { content: 'Review', status: 'pending' }, { content: LONG, status: 'pending' }],
  })
  await $.tool.call({ tool: 'Bash', command: 'cut pieces', description: 'Cut out the pieces', run_in_background: true })
  await $.tool.call({ tool: 'Bash', command: 'python ~/.claude/progress/progress.py run --name "Render the walk" -- render', description: 'Render the walk', run_in_background: true })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  // Every box a hover reveals, with the boxes it sits in (outermost first).
  const hoverOf = (node: Node) => node.hover ?? (node.props?.hover as Record<string, unknown> | undefined)
  const reveals = (node: Node, above: Node[], out: { box: Node; above: Node[] }[]) => {
    if (node.type === 'Box' && node.props?.display === 'none' && hoverOf(node)?.display === 'flex') out.push({ box: node, above })
    for (const kid of node.children ?? []) if (typeof kid === 'object' && kid) reveals(kid, [...above, node], out)
    return out
  }
  const texts = (node: Node): string => (typeof node === 'string' ? node : (node.children ?? []).map(texts).join(''))
  // With nothing opened, then with a beat's close-up open (the pulse, the close-up's bar, the tracks and the buttons).
  for (const opened of [null, 'open-p:0']) {
    if (opened) await ui.press({ key: opened })
    const found = reveals((await ui.drawn()) as Node, [], [])
    const shown = found.map(f => texts(f.box))
    // The cut beat's full name and each button's line are there to be shown.
    expect(shown.some(text => text.startsWith('3. Answer the questions'))).toBe(true)
    expect(shown).toContain('Ask Claude to update the list and its counts')
    for (const { box, above } of found) {
      // The desktop app lifts a PLACED box that a hover reveals into a pop-up card of its own, and shows that card
      // again after each redraw and while the keyboard focus is inside its keyed box (as after a click), whether the
      // pointer is there or not: the box that stayed on screen. So the revealed box itself is never placed...
      expect(box.props?.position).toBeUndefined()
      // ...and joins no hover group (a group lights from elsewhere in the band): only its own keyed box shows it.
      expect(hoverOf(box)?.scope).toBeUndefined()
      // It sits in a placed box that is always drawn and holds nothing else, so showing it moves nothing in the band,
      const holder = above.at(-1)
      expect(holder?.props?.position).toBe('absolute')
      expect(holder?.props?.display).toBeUndefined()
      expect(holder?.children?.length).toBe(1)
      expect(typeof holder?.props?.width).toBe('number')
      // inside a keyed box: the pointer over that box is what shows it.
      expect(above.some(node => node.type === 'Box' && typeof node.props?.key === 'string' && node.props.key !== '')).toBe(true)
      // Solid theme colours, so what the box lies over never shows through it.
      expect(JSON.stringify(box)).toContain('"backgroundColor":"text"')
      expect(JSON.stringify(box)).toContain('"color":"inverseText"')
    }
    // No other placed box is hidden for a hover to show.
    expect(JSON.stringify(await ui.drawn())).not.toMatch(/"position":"absolute"[^{}]*"display":"none"|"display":"none"[^{}]*"position":"absolute"/)
  }
  await ui.unmount()
})

test('every picture and its click areas share one ruler: a beat is pressed where it is drawn', async ($, on) => {
  type Node = { type?: string; props?: Record<string, unknown>; children?: Node[] }
  inProject(on)
  let next = 0
  on('tool.call', (_, e) =>
    e.tool === 'Bash' ? { result: { stdout: '', stderr: '', interrupted: false, backgroundTaskId: `bg${++next}` } } : { result: {} },
  )
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({
    tool: PLAN,
    scope: 'first_task',
    items: ['Gather', 'Build the long middle part', 'Check', 'Tidy', 'Ship'].map((content, i) => ({ content, status: i === 0 ? 'completed' : i === 1 ? 'in_progress' : 'pending' })),
  })
  await $.tool.call({ tool: 'Bash', command: 'render', description: 'Render the frames', run_in_background: true })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  // The band's width in columns, as the hook works it out from bodyColumns.
  const band = Math.round((Math.round(BAND.props.bodyColumns * 8.8) / 8.8) * 100) / 100
  const pictures = (node: Node, boxWidth: number | null, out: { svg: Node; boxWidth: number | null; overlay?: Node }[]) => {
    const kids = node.children ?? []
    const width = node.type === 'Box' && typeof node.props?.width === 'number' ? (node.props.width as number) : boxWidth
    for (const kid of kids) {
      // The empty frame that keeps the band's scroll (scrollAnchor) is no picture.
      if (kid.type === 'Svg' && kid.props?.isInteractive) continue
      if (kid.type === 'Svg') out.push({ svg: kid, boxWidth: width, overlay: kids.find(k => k.type === 'Box' && k.props?.position === 'absolute') })
      else pictures(kid, width, out)
    }
    return out
  }
  for (const opened of [null, 'open-p:1']) {
    if (opened) await ui.press({ key: opened })
    const found = pictures((await ui.drawn()) as Node, null, [])
    expect(found.length).toBeGreaterThan(opened ? 2 : 1)
    for (const { svg, boxWidth } of found) {
      // The credit lockup, the Done button's chevron and the corner buttons' icons: their exact px size is their design.
      if (['PulseWise · by Zoke', 'open', 'closed', 'fold', 'close'].includes(String(svg.props?.alt))) continue
      // A px width of its own would let the picture stretch apart from its click areas' columns.
      expect(svg.props?.width).toBeUndefined()
      expect(boxWidth).toBe(band)
    }
    // The pulse: each beat's click area starts where the beat is drawn, and 1 px down, level with the beat.
    const pulse = found.find(f => String(f.svg.props?.alt).startsWith('Progress'))
    const source = String(pulse?.svg.props?.source)
    const beats = [...source.matchAll(/<rect id="m\d+" x="([\d.]+)%" y="(\d+)"/g)].map(b => ({ x: (Number(b[1]) / 100) * band, y: Number(b[2]) }))
    const [spacer, row] = pulse?.overlay?.children ?? []
    expect(spacer?.props?.height).toBe(beats[0]!.y / 20)
    let at = 0
    const starts: number[] = []
    for (const kid of row?.children ?? []) {
      if (String(kid.props?.key ?? '').startsWith('open-')) starts.push(at)
      at += Number(kid.props?.width ?? 0)
    }
    expect(starts.length).toBe(beats.length)
    starts.forEach((start, i) => expect(Math.abs(start - beats[i]!.x)).toBeLessThan(0.1))
  }
  await ui.unmount()
})

test("the Done button's chevron is a drawn icon under the label's left room: right while shut, down while open, centred, its hover box in line", async ($, on) => {
  const { clock } = await windowsJob($, on, 'gone')
  await clock.advance(10_000)
  type Node = { type?: string; props?: Record<string, unknown>; children?: Node[] }
  const find = (node: Node, key: string): Node | undefined =>
    node.props?.key === key ? node : (node.children ?? []).map(kid => find(kid, key)).find(Boolean)
  for (const bodyColumns of [90, 40]) {
    const ui = await $.ui.mount({ ...BAND, props: { ...BAND.props, bodyColumns }, surface: 'desktop' })
    for (const isOpen of [false, true]) {
      const done = find((await ui.drawn()) as Node, 'b-done')
      const [chevronBox, button, press, tip] = done?.children ?? []
      // Over both, the whole pill's press area (a press on the chevron did nothing, 2026-12-07).
      expect(press?.props).toMatchObject({ position: 'absolute', top: 0, left: 0, height: '100%' })
      // The chevron first, so the button lies over it (a press on it is the button's); no text glyph anywhere.
      expect(chevronBox?.props).toMatchObject({ position: 'absolute', top: 0, left: 0, height: '100%', justifyContent: 'center' })
      const svg = chevronBox?.children?.[0]
      expect(svg?.props?.alt).toBe(isOpen ? 'open' : 'closed')
      expect(JSON.stringify(done)).not.toMatch(/[▸▾]/)
      // Its ink starts 10 px in (the label's room on the right) and is centred on the label, a little under the middle.
      const path = /d="([^"]+)"/.exec(String(svg?.props?.source))?.[1] ?? ''
      const points = [...path.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(m => [Number(m[1]), Number(m[2])] as const)
      const xs = points.map(p => p[0])
      const ys = points.map(p => p[1])
      expect(Math.min(...xs) - 0.75).toBe(isOpen ? 10 : 11.75)
      expect((Math.min(...ys) + Math.max(...ys)) / 2).toBe(7.75)
      // Down: wider than tall, its middle point lowest; right: taller than wide, its middle point furthest right.
      if (isOpen) expect([Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), points[1]?.[1]]).toEqual([7, 3.5, Math.max(...ys)])
      else expect([Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), points[1]?.[0]]).toEqual([3.5, 7, Math.max(...xs)])
      // The button: "Done · 1", its label (the text it draws) leaving the chevron's room.
      expect(button?.props).toMatchObject({ label: `${' '.repeat(4)}Done · 1` })
      // Its hover box: the first button's, just above it at its left edge, whole inside the band.
      expect(tip?.props).toMatchObject({ position: 'absolute', top: -1, left: 0 })
      expect(Number(tip?.props?.width)).toBeLessThan(bodyColumns)
      if (!isOpen) await ui.press({ key: 'toggle-done' })
    }
    await ui.press({ key: 'toggle-done' })
    await ui.unmount()
  }
})

test("the chevron in the band's top-right corner folds it to one row like another chat's pulse, and brings it back", async ($, on) => {
  await countedChat($, on)
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Read the notes', status: 'completed' }, { content: 'Work the notes into r03', status: 'in_progress' }, { content: 'Post r03', status: 'pending' }] })
  await $.tool.call({ tool: ESTIMATE, heading: 'A7 notes into r03', minutes: 6, points: [1, 4, 1] })
  await $.tool.call({ tool: COUNT, point: 2, subs: [{ name: 'Note 1: title timing', total: 1, unit: 'changes' }, { name: 'Note 2: photo entrance', total: 2, unit: 'changes' }] })
  await $.tool.call({ tool: COUNT, point: 2, sub: 'Note 1: title timing', done: 1 })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop', isWorking: true } as never)
  // Whole: the heading on its row with the chevron (pointing down) at its right end, the beats, the buttons.
  let drawn = await drawnText(ui)
  expect(drawn).toContain('Fold the bar to one row')
  // The chevron is at the centre of its own 18 px picture, which is the button: the click window fills it whatever a
  // column measures, so the highlight is even round the chevron, and its right edge is the band's, as the time left's.
  expect(drawn).toContain('M5.5 7.25 L9 10.75 L12.5 7.25')
  expect(drawn).toMatch(/"position":"absolute","top":0,"right":0,"flexDirection":"column"/)
  expect(drawn).toMatch(/"alt":"fold","width":18,"height":18/)
  expect(drawn).toMatch(/"width":"100%","height":"100%","overflow":"hidden","justifyContent":"center","alignItems":"center"/)
  expect(await ui.find({ key: 'open-p:1' })).toBeTruthy()
  // Folded: one row, as another chat's pulse shows: the heading, the %, a thin bar of the points, and what runs now.
  await ui.press({ key: 'fold' })
  drawn = await drawnText(ui)
  expect(drawn).toContain('"alt":"A7 notes into r03: ')
  expect(drawn).toContain('2. Work the notes into r03 · Note 2: photo entrance')
  expect(drawn).toContain('Show the whole bar')
  expect(drawn).toContain('M5.5 10.75 L9 7.25 L12.5 10.75')
  expect(await ui.find({ key: 'open-p:1' })).toBeUndefined()
  expect(drawn).not.toContain('Nudge')
  // The chevron (now pointing up) brings the whole band back, where it was.
  await ui.press({ key: 'fold' })
  expect(await ui.find({ key: 'open-p:1' })).toBeTruthy()
  expect(await drawnText(ui)).toContain('Fold the bar to one row')
  // The folded row's bar unfolds it too.
  await ui.press({ key: 'fold' })
  await ui.press({ key: 'unfold-bar' })
  expect(await ui.find({ key: 'open-p:1' })).toBeTruthy()
  await ui.unmount()
})

test('a list with no heading keeps the top row, under the chat\'s name, so the chevron always has its place', async ($, on) => {
  await countedChat($, on)
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Build the timeline', status: 'in_progress' }, { content: 'Send it', status: 'pending' }] })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop', isWorking: true } as never)
  const drawn = await drawnText(ui)
  expect(drawn).toContain('"alt":"This chat"')
  expect(await ui.find({ key: 'fold' })).toBeTruthy()
  await ui.unmount()
})

test("a bar's rounded ends are drawn, not clipped: no clip path in any picture", async ($, on) => {
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Write the notes', status: 'in_progress' }, { content: 'Send them', status: 'pending' }] })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const drawn = await drawnText(ui)
  expect(drawn).toContain('<rect id=\\"m0\\"')
  expect(drawn).not.toContain('clipPath')
  // The first segment starts in from the picture's left edge, never on it.
  expect(Number(drawn.match(/<rect id=\\"m0\\" x=\\"([\d.]+)%/)?.[1])).toBeGreaterThan(0)
  await ui.unmount()
})

test("each button's hover box lies just above its own button", async ($, on) => {
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Write the notes', status: 'in_progress' }] })
  await $.tool.call({ tool: PLAN, done: [1] })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const drawn = await drawnText(ui)
  // Every box over the button row is placed one row up, never past the button's left edge to its right.
  expect(drawn).toContain('"position":"absolute","top":-1,"left":0')
  await ui.unmount()
})

test("a beat's hover box lies above its bar, never under it where the next part's text would show through", async ($, on) => {
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const LONG = 'Answer the questions and explain every choice made in the images, the video and the review, one by one'
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Images and video', status: 'in_progress' }, { content: LONG, status: 'pending' }] })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const drawn = await drawnText(ui)
  const at = drawn.indexOf('"3. Answer') >= 0 ? drawn.indexOf('"3. Answer') : drawn.indexOf('"2. Answer')
  expect(at).toBeGreaterThan(0)
  // The placed box holding the cut beat's full name: one row up.
  const box = drawn.slice(drawn.lastIndexOf('"position":"absolute"', at), at)
  expect(box).toContain('"top":-1')
  await ui.unmount()
})

test('every position the band gives the app is a whole number of cells, the chevron\'s hover box too', async ($, on) => {
  await countedChat($, on)
  await $.tool.call({ tool: ESTIMATE, heading: 'Edit the pages' })
  await $.tool.call({ tool: COUNT, point: 1, subs: [{ name: 'Page one', total: 2, unit: 'edits' }, { name: 'Page two', total: 3, unit: 'edits' }] })
  // The desktop band, folded and with a beat opened (the terminal's places nothing).
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  for (const press of [null, 'open-p:0']) {
    if (press) await ui.press({ key: press })
    const drawn = await drawnText(ui)
    const positions = [...drawn.matchAll(/"(top|left|right|bottom)":(-?[0-9.]+)/g)].map(m => ({ prop: m[1], value: Number(m[2]) }))
    expect(positions.length).toBeGreaterThan(0)
    expect(positions.filter(p => !Number.isInteger(p.value))).toEqual([])
  }
  await ui.unmount()
})

test('on Windows (APPDATA set) the lockup is drawn at 82/90 of the Mac size, as the app shows it larger there', async ($, on) => {
  mock.env(on, { HOME: '/home/me', USERPROFILE: 'C:\\Users\\me', APPDATA: 'C:\\Users\\me\\AppData\\Roaming', CLAUDE_CODE_HOST_SESSION_ID: 'local_x' })
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'One', status: 'in_progress' }, { content: 'Two', status: 'pending' }] })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const drawn = await drawnText(ui)
  expect(drawn).toMatch(/<g transform=\\"scale\(0\.7744\)\\">/)
  expect(drawn).toMatch(/"alt":"PulseWise · by Zoke"[^{}]*"width":84[^{}]*"height":21/)
  await ui.unmount()
})

test("with no list of its own, the Other pulses button's hover box opens beside it in its row, whole, with no padding row; the credit is the lockup", async ($, on) => {
  const clock = mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x' })
  inProject(on)
  const now = Date.now()
  const other = { session: 'chat-2', title: 'Other chat', pct: 40, busy: true, line: 'working', updated: now, segs: [{ name: 'Build', fill: 0.4, state: 'running', weight: 10000 }] }
  on('fs.list', (_, e) => ({ value: pathOf(e).includes('/chats') ? [{ name: 'chat-2.json', kind: 'file', size: 10, mtimeMs: 1, isLink: false }] : [] }))
  on('fs.read', (_, e) => {
    if (pathOf(e).endsWith('/chats/chat-2.json')) return { value: JSON.stringify(other) }
    throw new Error('missing')
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await clock.advance(1100)
  for (const bodyColumns of [90, 40]) {
    const ui = await $.ui.mount({ ...BAND, props: { ...BAND.props, bodyColumns }, surface: 'desktop' })
    const drawn = await drawnText(ui)
    expect(drawn).toContain('Pulses of the other chats on this computer')
    // No empty row over the button, and no box above the band's top: the box sits in the button's own row, beside it.
    expect(drawn).not.toContain('"height":1}')
    expect([...drawn.matchAll(/"top":(-?\d+)/g)].map(m => Number(m[1])).every(top => top >= 0)).toBe(true)
    const box = /"top":0,"left":(\d+),"width":([1-9]\d*)/.exec(drawn)
    expect(Number(box?.[1])).toBeGreaterThan(0)
    expect(Number(box?.[1]) + Number(box?.[2])).toBeLessThanOrEqual(bodyColumns)
    // The credit: the lockup, the mark beside "PulseWise" over "by Zoke", both words outlined from the bundled fonts, the
    // whole lockup drawn at 0.85 of the shared size in a 92 x 23 px picture.
    expect(drawn).toMatch(/<g transform=\\"scale\(0\.85\)\\">.*<path class=\\"t1\\" transform=\\"translate\(36\.73 11\.27\)\\" d=\\"m4\.2-3\.2/)
    expect(drawn).toMatch(/<path class=\\"t3\\" transform=\\"translate\(36\.73 24\.34\)\\" d=\\"m[^"]*"\/><\/g>/)
    // Kept light: the app turns every picture into an image again on each click, and the full-precision outlines (about
    // 6,000 characters) made opening a beat slow (2026-12-05).
    const credit = /"source":"((?:[^"\\]|\\.)*)","alt":"PulseWise · by Zoke"/.exec(drawn)?.[1] ?? ''
    expect(credit.length).toBeGreaterThan(1000)
    expect(credit.length).toBeLessThan(4000)
    expect(drawn).toMatch(/"alt":"PulseWise · by Zoke"[^{}]*"width":92[^{}]*"height":23/)
    expect(drawn).not.toContain('<text')
    await ui.unmount()
  }
})

test('no picture embeds a font or a data URL: the desktop draws such a picture as nothing but its alt text', async ($, on) => {
  mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x', COMPUTERNAME: 'TESTPC' })
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  const stored = new Map<string, string>()
  on('fs.list', () => ({ value: [] }))
  on('fs.exists', (_, e) => ({ value: stored.has(pathOf(e)) }))
  on('fs.read', (_, e) => {
    const text = stored.get(pathOf(e))
    if (text === undefined) throw new Error('missing')
    return { value: text }
  })
  on('fs.write', (_, e) => {
    stored.set(pathOf(e), String((e as { text?: unknown }).text ?? ''))
    return { value: undefined }
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Edit the pages', status: 'in_progress' }, { content: 'Report back', status: 'pending' }] })
  await $.tool.call({ tool: COUNT, point: 1, done: 3, total: 5, unit: 'edits' })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const drawn = await drawnText(ui)
  expect(drawn).toContain('<text')
  expect(drawn).not.toContain('@font-face')
  expect(drawn).not.toContain('url(data:')
  expect(drawn).toContain('text{font-family:-apple-system')
  // The lockup is outlines: its picture starts straight with the band's own style.
  expect(drawn).toContain(`height=\\"23\\"><style>text{font-family:`)
  await ui.unmount()
})

test("the opened beat's % keeps a clear gap from the readout's ×", async ($, on) => {
  await countedChat($, on)
  await $.tool.call({ tool: COUNT, point: 1, done: 3, total: 5, unit: 'edits' })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'open-p:0' })
  const drawn = await drawnText(ui)
  await ui.unmount()
  const pct = Number(/x=\\"([\d.]+)%\\" y=\\"15\\" text-anchor=\\"end\\" font-size=\\"13\\"/.exec(drawn)?.[1])
  // The ×'s square (18 px) ends at the band's right edge; from the % to that square, a clear gap.
  expect(drawn).toContain('"alt":"close","width":18,"height":18')
  expect((1 - pct / 100) * 90 * 8.8).toBeGreaterThanOrEqual(18 + 12 - 0.1)
})

const findKey = (node: DrawnNode, key: string): DrawnNode | undefined =>
  node.props?.key === key ? node : (node.children ?? []).map(kid => findKey(kid, key)).find(Boolean)

/** A band with a finished point (Done · 1), another chat (Other pulses) and Nudge, at `bodyColumns`. */
const buttonRow = async ($: Engine, on: On) => {
  const clock = mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x' })
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  const other = { session: 'chat-2', title: 'Other chat', pct: 40, busy: true, line: 'working', updated: Date.now(), segs: [{ name: 'Build', fill: 0.4, state: 'running', weight: 10000 }] }
  on('fs.list', (_, e) => ({ value: pathOf(e).includes('/chats') ? [{ name: 'chat-2.json', kind: 'file', size: 10, mtimeMs: 1, isLink: false }] : [] }))
  on('fs.read', (_, e) => {
    if (pathOf(e).endsWith('/chats/chat-2.json')) return { value: JSON.stringify(other) }
    throw new Error('missing')
  })
  on('fs.write', () => ({ value: undefined }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Write the notes', status: 'in_progress' }, { content: 'Check them', status: 'pending' }] })
  await $.tool.call({ tool: PLAN, done: [1] })
  await clock.advance(1100)
}

/** The chevron's path points, from a chevron button's picture. */
const chevronPoints = (svg: DrawnNode | undefined) =>
  [...(/d="([^"]+)"/.exec(String(svg?.props?.source))?.[1] ?? '').matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(p => [Number(p[1]), Number(p[2])] as const)

test('Other pulses draws the same chevron as Done, made by one helper: right while shut, down while open, no text arrow', async ($, on) => {
  await buttonRow($, on)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  for (const isOpen of [false, true]) {
    const tree = (await ui.drawn()) as DrawnNode
    const side = findKey(tree, 'b-side')
    const done = findKey(tree, 'b-done')
    expect(JSON.stringify(side)).toContain('Other pulses · 1 working')
    expect(JSON.stringify(side)).not.toMatch(/[▸▾]/)
    // Both buttons are built the same way (chevronButton): the placed chevron first, the Button, the hover box.
    for (const button of [side, done]) {
      expect(button?.children?.map(kid => kid.type)).toEqual(['Box', 'Button', 'Box', 'Box'])
      expect(button?.children?.[0]?.props).toMatchObject({ position: 'absolute', top: 0, left: 0, height: '100%', justifyContent: 'center' })
    }
    const sideSvg = side?.children?.[0]?.children?.[0]
    expect(sideSvg?.props?.alt).toBe(isOpen ? 'open' : 'closed')
    const points = chevronPoints(sideSvg)
    const xs = points.map(p => p[0])
    const ys = points.map(p => p[1])
    // Down: wider than tall, its middle point lowest; right: taller than wide, its middle point furthest right.
    if (isOpen) expect([Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), points[1]?.[1]]).toEqual([7, 3.5, Math.max(...ys)])
    else expect([Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), points[1]?.[0]]).toEqual([3.5, 7, Math.max(...xs)])
    // The same picture, at the same size and place, as the Done button's in the same state.
    const doneOpen = done?.children?.[0]?.children?.[0]?.props?.alt === 'open'
    if (doneOpen === isOpen) expect(sideSvg?.props).toEqual(done?.children?.[0]?.children?.[0]?.props)
    await ui.press({ key: 'toggle-side' })
  }
  await ui.unmount()
})

test('the Done and Other pulses buttons are pressed where they are drawn: one label, the drawn pill with its chevron, hover boxes in line', async ($, on) => {
  await buttonRow($, on)
  for (const bodyColumns of [90, 30]) {
    const ui = await $.ui.mount({ ...BAND, props: { ...BAND.props, bodyColumns }, surface: 'desktop' })
    const tree = (await ui.drawn()) as DrawnNode
    for (const [key, name] of [['done', 'Done · 1'], ['side', 'Other pulses · 1 working']] as const) {
      const box = findKey(tree, `b-${key}`)
      const [chevronBox, button, press, tip] = box?.children ?? []
      // The press area: absolutely placed over the chevron picture and the button, the pill's whole width.
      expect(press?.props).toMatchObject({ position: 'absolute', top: 0, left: 0, height: '100%' })
      expect(JSON.stringify(press)).toContain(`"key":"press-${key}"`)
      // The Button's label is the text it draws, the chevron's room and the name, with no other children: the pill
      // the app draws and presses is that one string, chevron included.
      expect(button?.props?.label).toBe(`${' '.repeat(4)}${name}`)
      expect(button?.children ?? []).toEqual([])
      // The chevron lies inside that pill's left room (10 px padding and four no-break spaces, about 15 px).
      expect(Number(chevronBox?.children?.[0]?.props?.width)).toBeLessThanOrEqual(25)
      // Its hover box is placed from the same keyed box, just above it at its left edge, whole inside the band.
      expect(tip?.props).toMatchObject({ position: 'absolute', top: -1, left: 0 })
      expect(Number(tip?.props?.width)).toBeLessThan(bodyColumns)
    }
    await ui.unmount()
  }
})

for (const shown of [['desktop'], ['terminal', 'desktop']] as ('terminal' | 'desktop')[][])
  test(`a click on the band's buttons ${shown.includes('terminal') ? 'keeps the focus ring where a terminal draws it' : 'leaves its focus ring off them on the desktop'}, and the wheel always moves the band`, async ($, on) => {
    inProject(on)
    on('tool.call', () => ({ result: {} }))
    on('session.surfaces', () => ({ value: shown }))
    // The engine beneath: the ring and the window move as asked.
    on('ui.focus', { plugin: '*' }, () => ({}))
    on('ui.scroll', () => ({}))
    await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
    await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Write the notes', status: 'in_progress' }, { content: 'Report', status: 'pending' }] })
    const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
    await ui.press({ key: 'nudge' })
    const focus = await $.ui.focus({ component: 'AbovePrompt', requestId: 'band', plugin: 'pulsewise', element: 'nudge', origin: { kind: 'person' } } as never)
    if (shown.includes('terminal')) expect(focus?.deny ?? '').not.toContain('PulseWise')
    else expect(focus?.deny ?? '').toContain('PulseWise')
    // The wheel after the press: PulseWise never holds the band's window.
    const wheel = await $.ui.scroll({ component: 'AbovePrompt', requestId: 'band', offset: 1, by: 1, bodyRows: 10, contentRows: 20, origin: { kind: 'person' } } as never)
    expect(wheel?.deny ?? '').not.toContain('PulseWise')
    await ui.unmount()
  })

test("hovering the pulse's time left shows its note alone (no button, so no highlight round it), and the chevron's note is as tall as its button", async ($, on) => {
  await countedChat($, on)
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Edit the pages', status: 'in_progress' }, { content: 'Report back', status: 'pending' }] })
  await $.tool.call({ tool: ESTIMATE, heading: 'Edit the pages', minutes: 8, points: [6, 2] })
  type Node = { type?: string; props?: Record<string, unknown>; children?: Node[] }
  const find = (node: Node, key: string): Node | undefined =>
    node.props?.key === key ? node : (node.children ?? []).map(kid => find(kid, key)).find(Boolean)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const drawn = (await ui.drawn()) as Node
  const eta = find(drawn, 'eta-note')
  expect(JSON.stringify(eta)).toContain('From Claude’s estimate')
  expect(JSON.stringify(eta)).not.toContain('"type":"Button"')
  // The chevron's note: one 18 px square tall, as its click area, so the two share their top and bottom.
  const fold = JSON.stringify(drawn)
  expect(fold).toContain('Fold the bar to one row')
  expect(fold).toMatch(/"height":0\.9,"alignItems":"center","paddingX":1/)
  await ui.unmount()
})

test("the desktop's band opens with the same empty frame in every draw, so the app changes it in place and it scrolls after a click", async ($, on) => {
  const clock = mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x' })
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  on('session.surfaces', () => ({ value: ['desktop'] }))
  // The engine beneath: the ring and the window move as asked.
  on('ui.focus', { plugin: '*' }, () => ({}))
  on('ui.scroll', () => ({}))
  const now = Date.now()
  const other = (session: string, title: string) => ({
    session, host: `local_${session}`, project: '/projects/demo', parent: '', title, busy: true, pct: 40, line: 'working',
    updated: now, finishedAt: null, focusedAt: null, segs: [{ name: 'Build', fill: 0.4, state: 'running', weight: 10000 }],
  })
  const files: Record<string, unknown> = { 'a.json': other('chat-2', 'Site build'), 'b.json': other('chat-3', 'Notes round') }
  on('fs.list', (_, e) => ({ value: pathOf(e).includes('/chats') ? Object.keys(files).map(name => ({ name, kind: 'file', size: 10, mtimeMs: 1, isLink: false })) : [] }))
  on('fs.read', (_, e) => {
    const name = Object.keys(files).find(one => pathOf(e).includes(one))
    return { value: JSON.stringify(name ? files[name] : {}) }
  })
  on('fs.write', () => ({ value: undefined }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const names = Array.from({ length: 12 }, (_, i) => `Fix note ${i + 1} on the map`)
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: names.map((content, i) => ({ content, status: i === 0 ? 'in_progress' : 'pending' })) })
  await $.tool.call({ tool: COUNT, point: 1, done: 0, total: 9, unit: 'edits' })
  await clock.advance(1100)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  // The app keeps the band's window only when the content it redraws holds the same frame at the same place (scrollAnchor).
  const anchorOf = async () => {
    const first = ((await ui.drawn()) as { children?: unknown[] }).children?.[0]
    expect(JSON.stringify(first)).toContain('"isInteractive":true')
    return JSON.stringify(first)
  }
  const anchor = await anchorOf()
  await ui.press({ key: 'toggle-side' })
  expect(await anchorOf()).toBe(anchor)
  await ui.press({ key: 'open-p:0' })
  expect(await anchorOf()).toBe(anchor)
  await $.tool.call({ tool: COUNT, point: 1, done: 4, total: 9, unit: 'edits' })
  await clock.advance(500)
  // Nothing holds the band back while the wheel turns: a count shows at its next draw.
  await $.ui.scroll({ component: 'AbovePrompt', requestId: 'band', offset: 3, by: 1, bodyRows: 10, contentRows: 30, origin: { kind: 'person' } } as never)
  await $.tool.call({ tool: COUNT, point: 1, done: 5, total: 9, unit: 'edits' })
  await clock.advance(500)
  expect(await drawnText(ui)).toContain('5 / 9 edits')
  expect(await anchorOf()).toBe(anchor)
  await ui.unmount()
  const terminal = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await drawnText(terminal)).not.toContain('isInteractive')
  await terminal.unmount()
})

test("with only other chats' pulses to show, the desktop's band opens with that frame too", async ($, on) => {
  const clock = mock.clock(on, { now: Date.now() })
  mock.env(on, { HOME: '/home/me', CLAUDE_CODE_HOST_SESSION_ID: 'local_x' })
  inProject(on)
  const now = Date.now()
  const chat = { session: 'chat-2', host: 'local_chat-2', project: '/projects/demo', parent: '', title: 'Site build', busy: true, pct: 40, line: 'working',
    updated: now, finishedAt: null, focusedAt: null, segs: [{ name: 'Build', fill: 0.4, state: 'running', weight: 10000 }] }
  on('fs.list', (_, e) => ({ value: pathOf(e).includes('/chats') ? [{ name: 'a.json', kind: 'file', size: 10, mtimeMs: 1, isLink: false }] : [] }))
  on('fs.read', (_, e) => ({ value: JSON.stringify(pathOf(e).includes('a.json') ? chat : {}) }))
  on('fs.write', () => ({ value: undefined }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await clock.advance(1100)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await drawnText(ui)).toContain('Other pulses')
  expect(JSON.stringify(((await ui.drawn()) as { children?: unknown[] }).children?.[0])).toContain('"isInteractive":true')
  await ui.unmount()
})

test('the band\u2019s least height changes with its content, by less than a row, so a clicked band keeps its place when it scrolls', async ($, on) => {
  const { clock } = await countedChat($, on)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const least = async () => Number(/"minHeight":([\d.]+)/.exec(await drawnText(ui))?.[1])
  const heights = [await least()]
  for (const done of [1, 2, 3]) {
    await $.tool.call({ tool: COUNT, point: 1, done, total: 9, unit: 'pages' })
    await clock.advance(1100)
    heights.push(await least())
  }
  for (const height of heights) expect(height >= 0 && height < 0.5).toBe(true)
  expect(new Set(heights).size).toBe(4)
  await ui.unmount()
})
