// PulseWise · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Holds: the row over the pulse: what runs now or the opened beat's readout, its % and time left, its × and hover note.
// Needs: helpers.
// Gives: nothing; run with the whole folder (claude plugin test)

import { expect } from 'claude-code/testing'

import { BAND, COUNT, countedChat, drawnText, ESTIMATE, inProject, PLAN, test } from './helpers'

test('the readout shows only for a beat you open, and its \u00d7 closes it', async ($, on) => {
  inProject(on)
  on('tool.call', () => ({ result: {} }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, scope: 'first_task', items: [{ content: 'Plan the cut', status: 'completed' }, { content: 'Build the timeline', status: 'in_progress' }, { content: 'Send it', status: 'pending' }] })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop', isWorking: true } as never)
  // Nothing opened: no readout (no ×), only the line saying what runs now (the whole list's %, with no time left to show, is beside the pulse).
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

test('opening a beat moves only the %, over from the edge for the ×: the row over the pulse and the beats stay where they are', async ($, on) => {
  await countedChat($, on)
  await $.tool.call({ tool: ESTIMATE, heading: 'Pages', minutes: 8, points: [6, 2] })
  await $.tool.call({ tool: COUNT, point: 1, done: 3, total: 5, unit: 'edits' })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const layout = async () => {
    const drawn = await drawnText(ui)
    return {
      row: /<text x=\\"0\\" y=\\"15\\" font-size=\\"13\\"><tspan class=\\"t1\\" font-weight=\\"500\\">1\. Edit the pages</.test(drawn),
      pct: /<text x=\\"([\d.]+)%\\" y=\\"15\\" text-anchor=\\"end\\" font-size=\\"13\\"><tspan[^>]*>\d+%<\/tspan><tspan[^>]*> · \d+ min left</.exec(drawn)?.[1],
      beats: [...drawn.matchAll(/<rect id=\\"m\d+\\" x=\\"([\d.]+)%\\" y=\\"(\d+)\\" width=\\"([\d.]+)%/g)].map(b => b.slice(1).join(' ')),
    }
  }
  const shut = await layout()
  expect(shut.row).toBe(true)
  // No × there: the % ends at the band's edge, with no gap.
  expect(shut.pct).toBe('100.000')
  expect(shut.beats.length).toBe(2)
  expect(await ui.find({ key: 'close-detail' })).toBeUndefined()
  await ui.press({ key: 'open-p:0' })
  const open = await layout()
  expect({ ...open, pct: shut.pct }).toEqual(shut)
  expect((1 - Number(open.pct) / 100) * 90 * 8.8).toBeGreaterThanOrEqual(18 + 12 - 0.1)
  expect(await ui.find({ key: 'close-detail' })).toBeDefined()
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

test('with no time left to show, the % stands at the right end of the pulse, a beat open or not; with one, in the row over it', async ($, on) => {
  await countedChat($, on)
  await $.tool.call({ tool: COUNT, point: 1, done: 3, total: 5, unit: 'edits' })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const layout = async () => {
    const drawn = await drawnText(ui)
    const beats = [...drawn.matchAll(/<rect id=\\"m\d+\\" x=\\"([\d.]+)%\\" y=\\"\d+\\" width=\\"([\d.]+)%/g)].map(b => [Number(b[1]), Number(b[2])] as const)
    return {
      beside: /x=\\"100%\\" y=\\"10\\" text-anchor=\\"end\\"[^>]*>(\d+%)</.exec(drawn)?.[1],
      row: /y=\\"15\\" text-anchor=\\"end\\" font-size=\\"13\\"><tspan[^>]*>([^<]*)</.exec(drawn)?.[1],
      beats,
      end: (beats.at(-1)?.[0] ?? 0) + (beats.at(-1)?.[1] ?? 0),
    }
  }
  const shut = await layout()
  expect(shut.beside).toMatch(/^\d+%$/)
  expect(shut.row).toBe('')
  // The pulse ends short of the %, with a clear gap: three characters (about 21 px) and 16 px.
  expect((1 - shut.end / 100) * 90 * 8.8).toBeGreaterThanOrEqual(21 + 16 - 0.1)
  await ui.press({ key: 'open-p:0' })
  const open = await layout()
  // The opened beat's own % is in its readout; the list's stays, and no beat moves.
  expect(open.row).toBe('60%')
  expect(open.beside).toBe(shut.beside)
  expect(open.beats).toEqual(shut.beats)
  await ui.press({ key: 'close-detail' })
  // An estimate gives a time left: both go to the row, and the pulse is as wide as the band again.
  await $.tool.call({ tool: ESTIMATE, heading: 'Pages', minutes: 8, points: [6, 2] })
  const timed = await layout()
  expect(timed.beside).toBeUndefined()
  expect(timed.row).toMatch(/^\d+%$/)
  expect(timed.end).toBeGreaterThan(99.9)
  await ui.unmount()
})

/** The row's right-hand words, the % beside the pulse, and where the beats are. */
const placed = async (ui: { drawn: () => Promise<unknown> }) => {
  const drawn = await drawnText(ui)
  return {
    row: /y=\\"15\\" text-anchor=\\"end\\" font-size=\\"13\\"><tspan[^>]*>([^<]*)<\/tspan><tspan[^>]*>([^<]*)</.exec(drawn)?.slice(1).join(''),
    beside: /x=\\"100%\\" y=\\"10\\" text-anchor=\\"end\\"[^>]*>(\d+%)</.exec(drawn)?.[1],
    beats: [...drawn.matchAll(/<rect id=\\"m\d+\\" x=\\"([\d.]+)%\\" y=\\"\d+\\" width=\\"([\d.]+)%/g)].map(b => b.slice(1).join(' ')),
  }
}
const idle = { ...BAND, props: { ...BAND.props, isWorking: false }, surface: 'desktop' } as const
const endTurn = ($: Parameters<typeof countedChat>[0], reason = 'answer') =>
  $.turn.complete({ answer: 'Which pages?', durationMs: 1000, isAborted: reason !== 'answer', turnId: 't1', reason } as never)

for (const isEstimated of [false, true])
  test(`as Claude's turn ends on an open list, no beat moves (${isEstimated ? 'with an estimate' : 'with none'})`, async ($, on) => {
    await countedChat($, on)
    if (isEstimated) await $.tool.call({ tool: ESTIMATE, heading: 'Pages', minutes: 8, points: [6, 2] })
    await $.tool.call({ tool: COUNT, point: 1, done: 3, total: 5, unit: 'edits' })
    const working = await $.ui.mount({ ...BAND, surface: 'desktop' })
    const before = await placed(working)
    await working.unmount()
    await $.tool.call({ tool: 'mcp__ccd_turn__wrap_up', recap: 'asked a question', ask: 'Which pages?' })
    await endTurn($)
    const ui = await $.ui.mount(idle)
    const after = await placed(ui)
    expect(after.beats).toEqual(before.beats)
    // With no estimate the % keeps its place beside the pulse, and the row has the word alone.
    expect(after.row).toMatch(isEstimated ? /^waiting \u00b7 \d+%$/ : /^waiting$/)
    expect(after.beside).toBe(before.beside)
    // Nothing counts down, so nothing says where a time left comes from.
    expect(await drawnText(ui)).not.toContain('From Claude\u2019s estimate')
    await ui.unmount()
  })

test('a finished list says how long it took, and opening a beat moves none', async ($, on) => {
  await countedChat($, on)
  for (const status of ['in_progress', 'completed'])
    await $.tool.call({ tool: PLAN, scope: 'continuation', items: [{ content: 'Edit the pages', status: 'completed' }, { content: 'Report back', status }] })
  // Every point ticked with Claude still at work: nothing to say yet, but the row keeps its place.
  const working = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await drawnText(working)).toContain('"alt":"100%"')
  await working.unmount()
  await endTurn($)
  const ui = await $.ui.mount(idle)
  expect(await drawnText(ui)).toMatch(/"alt":"Done: \d+s"/)
  const shut = await placed(ui)
  expect(shut.beside).toBe('100%')
  await ui.press({ key: 'open-p:0' })
  const open = await placed(ui)
  expect(open.beats).toEqual(shut.beats)
  await ui.unmount()
})

test("the time left's note stays short of the fold arrow, in a narrow band too", async ($, on) => {
  await countedChat($, on)
  await $.tool.call({ tool: ESTIMATE, heading: 'Pages', minutes: 8, points: [6, 2] })
  type Node = { props?: Record<string, unknown>; children?: Node[] }
  const flat = (node: Node): Node[] => [node, ...(node.children ?? []).flatMap(kid => (typeof kid === 'object' && kid ? flat(kid) : []))]
  for (const bodyColumns of [24, 36, 90]) {
    const ui = await $.ui.mount({ ...BAND, props: { ...BAND.props, bodyColumns }, surface: 'desktop' })
    const note = flat((await ui.drawn()) as Node).find(node => node.props?.key === 'eta-note')
    const box = note && flat(note).find(node => node.props?.position === 'absolute')
    const { left, width } = (box?.props ?? {}) as { left: number; width: number }
    const px = bodyColumns * 8.8
    const row = /y=\\"15\\" text-anchor=\\"end\\" font-size=\\"13\\"><tspan[^>]*>([^<]*)<\/tspan><tspan[^>]*>([^<]*)</.exec(await drawnText(ui))
    const start = (px - ((row?.[1] ?? '') + (row?.[2] ?? '')).length * 7) / 8.8 + left
    expect(start).toBeGreaterThanOrEqual(-0.01)
    expect((start + width) * 8.8).toBeLessThanOrEqual(px - 18)
    await ui.unmount()
  }
})
