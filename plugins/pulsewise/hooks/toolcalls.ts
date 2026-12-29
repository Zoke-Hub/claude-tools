// PulseWise · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Holds: what PulseWise does at each tool call of Claude and its agents (one long hook, kept whole), and at a background task's end.
// Needs: band-opened, chat, list, list-layout, list-turnend, model, names, nudge, points-match, question, secrets, tell-briefs, tell-reminders, tell-tools, work-tasks, writer.
// Gives: onToolCall, endFromNotification, countRequest.

import { atom, read, update } from 'claude-code'
import type { Hook } from 'claude-code'

import { followKeys } from './band-opened'
import { clockNow } from './chat'
import { addedPoints, applyPlan, isNewPlan, isSameList, newPointNames, shortTicked, shortTickedNote, skippedTickNote, skippedTicks } from './list'
import { isLayoutLost, isPlanSentBack, organiseList, RECENT_KEPT } from './list-layout'
import { barState, isOnlyShort, wrapNote, wrapUp } from './list-turnend'
import { base, clip, EMPTY, isFinal, NAME_LIMIT, takeNotes } from './model'
import type { Api } from './model'
import { longNamesNote, shortenLong, toldLong } from './names'
import { clearNudge, isNudgeNote, nudgeWaiting } from './nudge'
import { noteStep, runningPoint } from './points-match'
import { boxAsk, cardAsk, orFromPhone } from './question'
import { scrubSecrets } from './secrets'
import { agentName, briefPoints, freshAgentLines, handedPoints, LOOKUP_AGENTS, planKey, unlaidNote, unlaidPoints } from './tell-briefs'
import { longCommandNote, progressReminder } from './tell-reminders'
import { addedNote, GROWN_NOTE, LONG_FOREGROUND_MS, PARALLEL_NOTE, REPORTS_ITSELF, TO_A_FILE } from './tell-tools'
import { addHeld, addTask, endTask, reviveAgent, SERVICE_WORDS } from './work-tasks'
import { LIST_LOST, mutate, redraw } from './writer'

const model = atom({ plugin: 'pulsewise', key: 'model' } as const, EMPTY)
const selected = atom({ plugin: 'pulsewise', key: 'selected' } as const, null)

// Claude's requests in this chat, and the last one whose calls were counted: calls sent together count once (m.calls).
let requests = 0
let countedRequest = 0

/** A reload starts from a clean slate: no request counted. */
export function resetCalls() {
  requests = 0
  countedRequest = 0
}

/** One more request of Claude's own. */
export function countRequest() {
  requests += 1
}

/** Reads a background task's end from its notification text. */
export function endFromNotification($: Api, text: string) {
  const blocks = text.split('</task-notification>')
  const ends: { id: string; status: string; toolUseId: string | null }[] = []
  for (const block of blocks) {
    const id = /<task-id>([^<]+)<\/task-id>/.exec(block)?.[1]?.trim()
    if (!id) continue
    const status = /<status>([^<]+)<\/status>/.exec(block)?.[1]?.trim() ?? 'completed'
    const toolUseId = /<tool-use-id>([^<]+)<\/tool-use-id>/.exec(block)?.[1]?.trim() ?? null
    ends.push({ id, status, toolUseId })
  }
  if (!ends.length) return
  void mutate($, (m, now, fx) => {
    let changed = false
    for (const end of ends) {
      const t = m.tasks.find(one => one.id === end.id || (end.toolUseId !== null && one.id === end.toolUseId))
      if (!t || isFinal(t)) continue
      // A command that ended badly takes the helper job it reports with it (endTask).
      endTask(m, t, end.status === 'completed', now, fx, end.status === 'completed' ? undefined : end.status)
      changed = true
    }
    return changed
  })
}

/** The two tools that run a command. */
const isShell = (tool: string) => tool === 'Bash' || tool === 'PowerShell'

function describeTool(tool: string, text: (key: string) => string): string | null {
  switch (tool) {
    case 'AskUserQuestion':
      return 'waiting for your answer'
    case 'ExitPlanMode':
      return 'waiting for you to approve the plan'
    case 'Bash':
    case 'PowerShell':
      return text('description') || clip(text('command'), 50)
    case 'Read':
      return `Reading ${base(text('file_path'))}`
    case 'Edit':
    case 'MultiEdit':
      return `Editing ${base(text('file_path'))}`
    case 'Write':
      return `Writing ${base(text('file_path'))}`
    case 'Grep':
    case 'Glob':
      return 'Searching files'
    case 'Agent':
    case 'Task':
      return `Agent: ${text('description')}`
    case 'WebSearch':
      return 'Searching the web'
    case 'WebFetch':
      return 'Reading a web page'
    case 'Skill':
      return `Loading skill ${text('skill')}`
    case 'ToolSearch':
      return 'Loading tools'
  }
  if (tool.startsWith('mcp__')) return tool.split('__').slice(2).join(' ').replace(/_/g, ' ')
  return tool
}

/** Every tool call of the chat, Claude's own and its agents': the list, the agents, the background work and the reminders follow it. */
export async function onToolCall($: Api, e: Parameters<Hook<'tool.call'>>[1], next: Parameters<Hook<'tool.call'>>[2], isOrganised: boolean, isSideBySide: boolean): Promise<Awaited<ReturnType<Hook<'tool.call'>>>> {
  const input = e as unknown as Record<string, unknown>
  const tool = String(input.tool)
  const toolUseId = String(input.tool_use_id ?? '')
  const agentId = typeof input.agentId === 'string' ? input.agentId : undefined
  const text = (key: string) => (typeof input[key] === 'string' ? (input[key] as string) : '')

  // PulseWise's own tools are answered by their own hooks (register.tsx).
  if (tool.startsWith('mcp__pulsewise__')) return next(e)

  // An agent handed points by number is refused while any of them, still open, has no parts or count laid out: its
  // job's steps are named after them (agentProgressLines), so laid out first they fill; laid out later they never do.
  if (!agentId && (tool === 'Agent' || tool === 'Task') && !LOOKUP_AGENTS.test(text('subagent_type'))) {
    const bare = unlaidPoints(await read($, model),text('prompt'), text('description'))
    if (bare.length) return { deny: unlaidNote(bare) }
  }

  if (!agentId && tool.includes('ccd_turn__')) {
    let note = ''
    if (tool.endsWith('__update_plan')) {
      // The list as PulseWise keeps it: a point named with a code in it is kept with "[code]" in its place. The call
      // itself goes on to the app unchanged.
      const sent = Array.isArray(input.items) ? (input.items as { content?: unknown; status?: unknown }[]) : null
      const items = sent ? sent.map(item => ({ ...item, content: scrubSecrets(String(item.content ?? '')) })) : null
      const listInput: Record<string, unknown> = items ? { ...input, items } : input
      const before = await read($, model)
      const isNew = !!items && !isSameList(before.points, items)
      const isOpen = !!items && items.some(item => item.status !== 'completed')
      // A new list goes to the small model to be laid out, once the person's request is known (prompt.submit),
      // unless it is the plan it last laid out, sent back.
      const isSentBack = isNew && isPlanSentBack(before.plan, items)
      // A point ticked done that never ran (not in progress, not counted, no work on it): the call is refused, the
      // app's list unchanged, and Claude told what to send instead.
      const skipped = skippedTicks(before, listInput, isSentBack)
      if (skipped.length) {
        // Kept for the turn's end: a refused tick sent beside wrap_up (or with no turn left to fix it) would leave
        // the point open for good, the list never finishing. The end of the turn ticks them (wrapUp).
        await mutate($, m => {
          const names = m.refusedTicks?.turn === m.turn ? m.refusedTicks.names : []
          m.refusedTicks = { turn: m.turn, names: [...new Set([...names, ...skipped.map(s => s.name)])] }
          return true
        })
        return { deny: skippedTickNote(skipped) }
      }
      const isOrganising = isOrganised && !!before.request && isNew && isOpen && items.length >= 2 && !isSentBack
      const added = addedPoints(before, listInput)
      const parallel = !isSideBySide ? '' : isNewPlan(before, listInput) ? PARALLEL_NOTE : added.length ? addedNote(added) : ''
      // A name longer than the bar shows whole: Claude is asked once to rename it, so no label has to guess at it.
      const long = items ? items.flatMap((item, i) => (item.status !== 'completed' && item.content.length > NAME_LIMIT && !toldLong.has(item.content) ? [{ n: i + 1, name: item.content }] : [])) : []
      for (const one of long) toldLong.add(one.name)
      // Points added to a list estimated already (new to it, still open; not one renamed in place): Claude is asked for its new estimate.
      const isGrown = !isNew && !!items && before.list?.estimateMin != null && newPointNames(before.points, items).length > 0
      // Moving points on a list the bar doesn't have (lost in a restart or compaction): Claude is asked for it whole.
      const isLost = !items && !before.points.length && (input.advance === true || Array.isArray(input.done) || typeof input.start === 'number')
      note = [isLost ? LIST_LOST : '', parallel, isGrown ? GROWN_NOTE : '', longNamesNote(long)].filter(Boolean).join('\n\n')
      const { after } = await mutate($, (m, now, fx) => {
        // The plan sent back is the list in hand laid out again: its points keep their counts, times and work.
        applyPlan(m, listInput, now, fx, isSentBack)
        // A plan sent back carries over to the list it became; any other new list drops the old plan.
        if (isNew) m.plan = isSentBack && m.plan && m.list ? { ...m.plan, list: m.list.started } : null
        // A list Claude ticked done earlier in this same turn is still the work in hand (see isClaudeOnList).
        m.listTurn = m.turn
        return true
      })
      // A point ticked with listed parts left short and filled by no job (its job named its steps otherwise):
      // Claude is told which, so the bar doesn't show a done point over empty parts.
      const short = shortTicked(before, after)
      if (short.length) note = [note, shortTickedNote(short)].filter(Boolean).join('\n\n')
      // The bar follows the list at once (points added, gone, renamed), with short labels on the way for long names.
      redraw($, Date.now())
      shortenLong($, after)
      if (isOrganising) organiseList($, after)
      // A new pulse starts with every beat folded: nothing opened from the list before.
      if (isNew) {
        followKeys.clear()
        await update($, selected, () => null)
      }
    }
    // wrap_up closes every turn. It ticks the points in progress whose work is over; a point whose work runs on (a
    // job, an agent, a command) stays on the bar, running in the background, until that work ends; one never started,
    // or with a count of Claude's own still short, stays open, waiting (wrapUp). Claude reads which, and whether the
    // bar is on screen.
    if (tool.endsWith('__wrap_up')) {
      await mutate($, (m, now) => {
        // This turn's end-of-turn tick is done: its turn.complete runs none of its own.
        m.wrapTurn = m.turn
        const kept = wrapUp(m, now)
        const isAsked = input.blocked === true || !!text('ask').trim()
        m.asked = isAsked ? 'open' : null
        m.ask = boxAsk(input)
        m.hasWrapUp = true
        m.isLeft = !isAsked && isOnlyShort(kept)
        const said = wrapNote(kept, m.isLeft)
        note = said
          ? `${said}${barState(m, now)}${kept.background.length ? " Between turns only progress lines move it: don't promise the person a bar you can't see, give the count in your reply too." : ''}`
          : ''
        return true
      })
      redraw($, Date.now())
    }
    const ran = await next(e)
    // A new list, or points added to the current one: Claude reads, after the tool's answer, its estimate ask and
    // which points can run side by side.
    if (!note || ran.deny !== undefined || ran.isError) return ran
    return { ...ran, context: [...(ran.context ?? []), note] }
  }

  if (agentId) {
    // Progress lines a follow-up left for this agent (SendMessage above), handed over once with this call's answer.
    let owed = ''
    await mutate($, m => {
      const t = m.tasks.find(one => one.id === agentId)
      if (!t) return false
      // An agent that acts is running: between turns, or taken for ended, it runs again with the work its end closed.
      if (t.kind === 'agent' && t.state !== 'running') reviveAgent(m, t)
      // Its points renamed or re-planned since its last lines: fresh ones, with the line to restart its job.
      const handed = t.briefedOn
      if (handed && handed.points.every(i => m.points[i]) && planKey(m, handed.points) !== handed.key) t.followUp = freshAgentLines(m, t, handed.points, true)
      if (t.followUp) {
        owed = t.followUp
        delete t.followUp
      }
      t.actions += 1
      if (isShell(tool) && text('command')) t.commands = [...(t.commands ?? []), scrubSecrets(text('command')).slice(0, 400)].slice(-12)
      return true
    })
    const ran = await next(e)
    const result = ('result' in ran ? ran.result : undefined) as Record<string, unknown> | undefined
    const taskId = result && typeof result === 'object' ? (result.backgroundTaskId as string | undefined) : undefined
    if (taskId && isShell(tool))
      await mutate($, (m, now) => {
        const agent = m.tasks.find(one => one.id === agentId)
        const name = text('description') || clip(text('command'), 48)
        addTask(m, { id: taskId, kind: 'shell', name, started: now, command: text('command') || null, owner: agentId, point: agent?.point ?? runningPoint(m) }, now)
        return true
      })
    if (!owed) return ran
    if (ran.deny !== undefined) {
      // A refused call carries nothing back: the lines wait for the agent's next one (unless a newer follow-up came).
      await mutate($, m => {
        const t = m.tasks.find(one => one.id === agentId)
        if (!t || t.followUp) return false
        t.followUp = owed
        return true
      })
      return ran
    }
    return { ...ran, context: [...(ran.context ?? []), owed] }
  }

  // A follow-up to one of this chat's working agents (SendMessage) brings fresh progress lines: its point's number as
  // the list stands now, so the new work lands on its own beat, not on the point its first brief named. The message
  // itself is never changed (auto mode has already reviewed it, and refuses a call changed after its review): the
  // lines wait on the agent and reach it with the answer to its next call.
  if (tool === 'SendMessage' && typeof input.message === 'string' && text('to')) {
    const to = text('to')
    const before = await read($, model)
    const agent = before.tasks.find(t => t.kind === 'agent' && t.briefed && (t.id === to || agentName(t) === to))
    if (agent && before.points.length) {
      // The follow-up's own words name its point (it may hand the agent another point's work), else the one Claude is on.
      // Only points it names by number move the agent (several of them too). Its other words never do: a follow-up
      // that says "cut the testing" is no move to the list's test point. A message naming none reads the agent's title
      // ("Spine: points 1-5"), as its brief did. Else the agent keeps the point it is on.
      const named = briefPoints(before, String(input.message), agentName(agent))
      const point = named.length ? named[0]! - 1 : agent.point
      await mutate($, m => {
        const one = m.tasks.find(t => t.id === agent.id)
        if (!one) return false
        if (point >= 0) one.point = point
        // A second follow-up before the agent acts replaces the first one's lines: they are sent once. A running job
        // is told how to restart if the message changes its work.
        // A message naming no points keeps the points the agent was handed (several of them too), never only its first.
        const kept = !named.length && (one.briefedOn?.points.length ?? 0) > 1 && one.briefedOn?.points.every(i => m.points[i]) ? one.briefedOn.points : null
        one.followUp = freshAgentLines(m, one, kept ?? handedPoints(named, point), false)
        return true
      })
    }
  }
  const described = describeTool(tool, text)
  const label = described && scrubSecrets(described)
  const isWaiting = tool === 'AskUserQuestion' || tool === 'ExitPlanMode'
  if (label)
    await mutate($, (m, now) => {
      m.actions = [...(m.actions ?? []), { label, started: now, toolUseId, isWaiting, ...(isWaiting ? { ask: cardAsk(tool, input) } : {}) }].slice(-20)
      // Claude's steps since the person's message, for the small model laying out a new list.
      if (isOrganised && !isWaiting && m.recent?.[m.recent.length - 1] !== label) m.recent = [...(m.recent ?? []), label].slice(-RECENT_KEPT)
      // The step's own words (a command's description) say which point it is: the bar follows them even when the
      // list lags behind.
      noteStep(m, text('description'), now)
      return true
    })
  // How long the call took, on the engine's clock.
  const request = requests
  const calledAt = await clockNow($)
  const ran = await (tool === 'AskUserQuestion' ? orFromPhone(input, next(e)) : next(e))
  const tookMs = (await clockNow($)) - calledAt
  const said: { reminder: string | null } = { reminder: null }
  await mutate($, (m, now, fx) => {
    // One more of Claude's own calls (several sent together are one): a point in progress gone a while without its
    // count gets a reminder.
    if (requests === 0 || request !== countedRequest) m.calls = (m.calls ?? 0) + 1
    countedRequest = request
    said.reminder = [progressReminder(m, now), takeNotes(m)].filter(Boolean).join('\n') || null
    let changed = true
    const action = (m.actions ?? []).find(a => a.toolUseId === toolUseId)
    if (action) {
      // A question to the person: the time it stood open was theirs, not the work's.
      if (action.isWaiting) addHeld(m, now - action.started)
      m.actions = (m.actions ?? []).filter(a => a.toolUseId !== toolUseId)
    }
    const result = ('result' in ran ? ran.result : undefined) as Record<string, unknown> | undefined
    // A workflow's run comes back as a task id. Other tools name tasks they only look at or stop (TaskStop, TaskUpdate).
    const taskId = result && typeof result === 'object' ? ((result.backgroundTaskId ?? (tool === 'Workflow' ? (result.taskId ?? result.task_id) : undefined)) as string | undefined) : undefined
    // A background task Claude stops sends no end notification: TaskStop (KillShell before it) is its end. A
    // command a helper job reports (covered) takes its job with it, and an agent its own work (endTask).
    if (tool === 'TaskStop' || tool === 'KillShell') {
      const stopped = text('task_id') || text('shell_id')
      const t = m.tasks.find(one => one.id === stopped && !isFinal(one))
      if (t) {
        endTask(m, t, false, now, fx, 'stopped')
        changed = true
      }
    }
    if (taskId && tool !== 'Monitor' && tool !== 'Agent') {
      const name = isShell(tool) ? text('description') || clip(text('command'), 48) : `${tool}: ${text('description') || text('name') || taskId}`
      addTask(m, { id: taskId, kind: isShell(tool) ? 'shell' : 'task', name, started: now, command: text('command') || null }, now)
      const command = text('command')
      if (isShell(tool) && TO_A_FILE.test(command) && !REPORTS_ITSELF.test(command) && !SERVICE_WORDS.test(`${name} ${command}`)) {
        const note = `"${name}" sends its output to a file, so the bar can't count it. If it takes more than half a minute, report it: \`progress.py start\` / \`step "<name>" done total\` as its parts finish, or run it through \`progress.py run\` with its done/total lines still printed (not only written to the file).`
        said.reminder = [said.reminder, `PulseWise: ${note}`].filter(Boolean).join('\n')
      }
      changed = true
    }
    // A long command in the foreground, not through the helper: the bar sat still while it ran. Said once per list.
    if (!taskId && isShell(tool) && tookMs > LONG_FOREGROUND_MS) {
      const long = longCommandNote(m, scrubSecrets(text('description') || clip(text('command'), 48)), text('command'), tookMs)
      if (long) {
        said.reminder = [said.reminder, long].filter(Boolean).join('\n')
        changed = true
      }
    }
    return changed
  })
  // A layout asked for and never answered (a reload mid-ask, a timeout) is asked again (see organiseList's states).
  const current = await read($, model)
  if (isOrganised && isLayoutLost(current, Date.now())) organiseList($, current)
  if (!said.reminder || ran.deny !== undefined || ran.isError) return ran
  // A mid-turn Nudge is read with this answer.
  if (nudgeWaiting === 'reminder' && isNudgeNote(said.reminder)) clearNudge()
  return { ...ran, context: [...(ran.context ?? []), said.reminder] }
}
