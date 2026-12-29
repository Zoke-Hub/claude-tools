// PulseWise · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Holds: the registering of PulseWise's hooks (the module hooks.json names), and the clean slate at a reload.
// Needs: band, band-opened, band-parts, band-shown, chat, chats, helper, list-counts, list-layout, list-timelog, list-turnend, live, model, names, nudge, points, points-match, poll, question, secrets, tell-briefs, tell-tools, toolcalls, work-alive, work-jobs, work-tasks, writer.
// Gives: register.

import { atom, read } from 'claude-code'
import type { Register } from 'claude-code'

import type { ChatPhase } from '../types'

import { drawBand } from './band'
import { resetOpened } from './band-opened'
import { LOCKUP_SCALE_MAC, LOCKUP_SCALE_WINDOWS, readMark, setLockupScale } from './band-parts'
import { logBand, logSurfaces, noteSecond, resetShown } from './band-shown'
import { appData, learnChat, learnProject, resetChat, session } from './chat'
import { resetChats } from './chats'
import { installHelper, noteLoaded } from './helper'
import { applyCount, applyEstimate } from './list-counts'
import { REQUEST_KEPT } from './list-layout'
import { learnMachine, machine, modelName, resetTimeLog, setModelName } from './list-timelog'
import { isOnlyShort, tickCounted, tickRefused, wrapUp } from './list-turnend'
import { resetLive } from './live'
import { blockText, copy, EMPTY, isAnyWorkRunning, LINGER_MS } from './model'
import type { Api } from './model'
import { resetNames } from './names'
import { clearNudge, isNudgeNote, nudgeWaiting, QUIET_AFTER_MS, quietNudge, resetNudge } from './nudge'
import { modelTag, resetDrawing } from './points'
import { matchingPoint } from './points-match'
import { poll, resetPoll } from './poll'
import { boxAsk, clearReply, isRepeat, noteClosing, noteReply, REPEAT_CALL, resetQuestion } from './question'
import { scrubSecrets } from './secrets'
import { agentProgressLines, briefPoints, handedPoints, LOOKUP_AGENTS, markHanded } from './tell-briefs'
import { longJobsBlock, registerTools, resetTools } from './tell-tools'
import { countRequest, endFromNotification, onToolCall, resetCalls } from './toolcalls'
import { agentStateOf, moveAgent } from './work-alive'
import { resetJobs } from './work-jobs'
import { addHeld, addTask } from './work-tasks'
import { mutate, redraw, resetWriter, restoreList, takeOwnKept } from './writer'

const model = atom({ plugin: 'pulsewise', key: 'model' } as const, EMPTY)

/**
 * The chat goes on under another session id (after /clear, or another conversation resumed in the same process), which
 * starts no session anew: PulseWise follows it. Its jobs are read by the new id, the old conversation's list goes, and
 * the one kept with this conversation, if any, comes back.
 */
async function followSession($: Api) {
  if (!session || (await $.session.id()) === session) return
  resetChats()
  resetJobs()
  resetWriter()
  await learnChat($)
  await learnProject($)
  await mutate($, m => {
    // Everything of the old conversation goes, the fields an empty model leaves out too. The person's latest message
    // (prompt.submit, before this turn's start) is the new one's already.
    for (const key of Object.keys(m)) if (key !== 'request' && key !== 'recent') Reflect.deleteProperty(m, key)
    Object.assign(m, copy(EMPTY))
    return true
  })
  await takeOwnKept($)
}

/** Where a message comes from that the person wrote themself: here, on a phone, in the desktop app, in a chat app. */
const FROM_THE_PERSON: ReadonlySet<string> = new Set(['composer', 'bridge', 'sdk', 'channel', 'unclassified'])

export const register: Register = (on, options) => {
  // On unless the person turns it off: Claude starts independent points side by side, unasked.
  const isSideBySide = options.sideBySide !== false
  const isOrganised = options.organiseLists !== false
  // A reload runs register again: start from a clean slate.
  resetChat()
  resetPoll()
  resetChats()
  resetWriter()
  resetNudge()
  resetLive()
  resetOpened()
  resetShown()
  resetJobs()
  resetTools()
  resetNames()
  resetTimeLog()
  resetCalls()
  resetQuestion()
  resetDrawing()
  // The turn in which Folio asks a question again: nothing of the chat's own.
  let repeatTurn: string | null = null

  on('session.start', async ($, e, next) => {
    const started = await next(e)
    await learnChat($)
    // Only Windows sets APPDATA: there the app shows the lockup larger, so it is drawn smaller (see LOCKUP_SCALE_WINDOWS).
    setLockupScale(appData ? LOCKUP_SCALE_WINDOWS : LOCKUP_SCALE_MAC)
    await learnProject($)
    // The list kept with the conversation, when this session starts without one (an app restart, a resume, a compaction).
    await restoreList($).catch(() => undefined)
    void installHelper($).catch(() => undefined)
    void noteLoaded($).catch(() => undefined)
    readMark($)
    await registerTools($)
    void learnMachine($).catch(() => undefined)
    $.clock.every(1000, () => {
      noteSecond()
      void poll($)
    })
    // Loaded again after an update, in a chat where nothing moves: the band is drawn anew by this copy, not at the next change.
    redraw($, Date.now())
    return started
  })

  // How long jobs get a bar, sent once per conversation whether or not side-by-side planning is on.
  on('prompt.context', async ($, e, next) => next({ ...e, blocks: [...e.blocks, longJobsBlock(isOrganised, isSideBySide ? `${$.plugin.root}/progress/cheaper-agents.md` : null)] }))

  // The person's latest message, for the small model that lays out a new list (organiseList); Claude's work starts over.
  on('prompt.submit', async ($, e, next) => {
    // The person writes: that answers what Claude asked. (A background task's end, a timer, another chat or a plugin doesn't.)
    // (Nor does a /compact they type: the question is asked again after it.)
    if (!e.isMeta && e.command?.name !== 'compact' && (!e.origin || FROM_THE_PERSON.has(e.origin.kind))) {
      const { changed } = await mutate($, m => {
        if (m.asked !== 'open') return false
        m.asked = 'answered'
        return true
      })
      // Its row leaves the band at once.
      if (changed) redraw($, Date.now())
    }
    // (Folio's question asked again is nobody's request.)
    if (isOrganised && !e.command && !e.isMeta && !isRepeat(e.text) && e.text.trim()) {
      const request = scrubSecrets(e.text.trim()).slice(0, REQUEST_KEPT)
      await mutate($, m => {
        m.request = request
        m.recent = []
        return true
      })
    }
    return next(e)
  }).catch(($, e, next) => next(e))

  // Claude's count for a point's own work, and its estimate for a new list: applied, and the bar drawn at once.
  on('tool.call', { tool: 'mcp__pulsewise__count' }, async ($, e) => {
    let reply = ''
    await mutate($, (m, now, fx) => {
      reply = applyCount(m, e as unknown as Record<string, unknown>, now, fx)
      return true
    })
    redraw($, Date.now())
    return { result: reply }
  }).catch(() => ({ result: 'PulseWise could not take the count this time.' }))

  on('tool.call', { tool: 'mcp__pulsewise__estimate' }, async ($, e) => {
    let reply = ''
    await mutate($, (m, now) => {
      reply = applyEstimate(m, e as unknown as Record<string, unknown>, now)
      return true
    })
    return { result: reply }
  }).catch(() => ({ result: 'PulseWise could not take the estimate this time.' }))

  on('tool.call', async ($, e, next) => {
    if (!String(e.tool_use_id).startsWith(REPEAT_CALL)) return onToolCall($, e, next, isOrganised, isSideBySide)
    // A question Folio asks again after a fold is the one asked already (question.ts), its buttons with it.
    await mutate($, m => {
      if (m.asked !== 'open' || m.ask) return false
      m.ask = boxAsk(e as unknown as Record<string, unknown>)
      return true
    })
    return next(e)
  }).catch(($, e, next) => next(e))

  // An agent that does work gets PulseWise's progress lines in its brief: its job then carries the agent's own name and
  // its point's number, and lands on its own beat. Its model is kept, for the tag beside its name.
  on('agent.spawn', async ($, e, next) => {
    const name = e.description || e.subagentType
    let prompt = e.prompt
    let spawnPoint = -1
    let briefPointsAt: number[] = []
    const isBriefed = !!e.description && !LOOKUP_AGENTS.test(e.subagentType)
    if (isBriefed) {
      const m = await read($, model)
      // Points the brief (else the agent's title) names by number win over a guess from the agent's name; several get
      // one job each.
      const named = briefPoints(m, e.prompt, e.description)
      const point = named.length ? named[0]! - 1 : m.points.length ? matchingPoint(m, `Agent: ${name}`, Date.now()) : -1
      prompt = `${e.prompt}\n\n${agentProgressLines(name, point >= 0 ? point + 1 : null, m, named)}`
      spawnPoint = point
      briefPointsAt = handedPoints(named, point)
    }
    const spawned = await next({ ...e, prompt })
    if (spawned.agentId) {
      const id = spawned.agentId
      // Kept only when it differs from the chat's own model: every agent tagged with the chat's model says nothing.
      const sent = (spawned as { model?: string }).model ?? e.model ?? null
      const agentModel = modelTag(sent) && modelTag(sent) !== modelTag(e.parentModel) ? sent : null
      await mutate($, (m, now) => {
        addTask(m, { id, kind: 'agent', name: `Agent: ${name}`, started: now, command: null, model: agentModel, ...(spawnPoint >= 0 ? { point: spawnPoint } : {}) }, now)
        const added = m.tasks.find(t => t.id === id)
        if (added && isBriefed) {
          added.briefed = true
          markHanded(m, added, briefPointsAt)
        }
        return true
      })
    }
    return spawned
  }).catch(($, e, next) => next(e))

  on('turn.start', async ($, e, next) => {
    if (isRepeat(e.text)) repeatTurn = e.turnId
    else if (!e.agentId) {
      await followSession($).catch(() => undefined)
      // Claude's turn runs (after a reply, a Stop or a background task's end): its own part moves again. The time it
      // waited on the person counts against no point. (Its tools, if a reload came since they were declared.)
      await mutate($, (m, now) => {
        if (m.waitFrom != null) addHeld(m, now - m.waitFrom)
        m.waitFrom = null
        clearReply(m)
        m.phase = 'working'
        m.phaseAt = now
        m.turn += 1
        // Claude is back: the points its last wrap_up left open are its own to tick again.
        for (const p of m.points) p.wrappedAt = null
        return true
      })
      await registerTools($)
      setModelName(await $.session.model().catch(() => modelName))
      if (!machine) void learnMachine($).catch(() => undefined)
    }
    return next(e)
  })

  // The windows this chat draws in, as they come and go: for the log of a band gone missing.
  on('session.attach', async ($, e, next) => {
    void logBand($, 'attach', { surface: e.surface, client: e.clientId })
    return next(e)
  }).catch(($, e, next) => next(e))
  on('session.detach', async ($, e, next) => {
    void logBand($, 'detach', { surface: e.surface, client: e.clientId, reason: e.reason })
    return next(e)
  }).catch(($, e, next) => next(e))

  // Each request of Claude's own: the calls it sends count as one (m.calls).
  on('turn.step', async function* ($, e, next) {
    if (e.agentId === undefined) countRequest()
    return yield* next(e)
  })

  on('turn.complete', async ($, e, next) => {
    const ended = await next(e)
    const agentId = (e as unknown as { agentId?: string }).agentId
    if (e.turnId === repeatTurn) return ended
    if (agentId) {
      // A background agent's turn also ends while it waits on its own background command; it wakes again when that
      // command ends. The app's own word for it says which (agentStateOf); with no word (the list unanswered), the
      // regular check decides later, and nothing ends now.
      const agents = await $.agent.list().catch(() => null)
      if (agents)
        await mutate($, (m, now, fx) => {
          const t = m.tasks.find(one => one.id === agentId && one.kind === 'agent')
          if (!t) return false
          const info = agents.find(a => a.id === agentId)
          return moveAgent(m, t, agentStateOf(info), now, fx, info?.status)
        })
    } else {
      // Its turn over: with points still open Claude's own part stands still, waiting for the person (or stopped by
      // them); its background work runs on, and shows. A step matched to a waiting point this turn no longer counts.
      const isStop = e.isAborted
      // A mid-turn Nudge the turn ended without reading: asked quietly once the turn is over (not after the person's Stop,
      // when its note waits for the next turn).
      const wasWaiting = nudgeWaiting === 'reminder'
      if (wasWaiting) clearNudge()
      if (wasWaiting && !isStop) $.clock.after(QUIET_AFTER_MS, () => void quietNudge($))
      await mutate($, (m, now) => {
        m.actions = []
        if (wasWaiting && !isStop) m.notes = (m.notes ?? []).filter(note => !isNudgeNote(note))
        // A turn that ended with no wrap_up (an app with no such tool): the same end-of-turn tick (wrapUp). Only for a
        // turn that ended with an answer (not a Stop, an API error or a refusal), and not twice in a turn that had its
        // wrap_up.
        if (e.reason === 'answer' && m.wrapTurn !== m.turn) {
          m.wrapTurn = m.turn
          const kept = wrapUp(m, now)
          // In an app that has wrap_up, a turn without one asked the person nothing either: once the question before it is
          // answered, a short count waits on nobody.
          if (m.hasWrapUp && m.asked !== 'open') m.isLeft = isOnlyShort(kept)
        }
        // A refused tick that came after this turn's wrap_up (sent beside it): ticked now, the turn being over.
        // So is a point whose last count came after it.
        if (e.reason === 'answer') {
          tickRefused(m, now)
          tickCounted(m, now)
        }
        noteClosing(m, e.answer)
        const isOpen = m.points.some(p => p.state !== 'done')
        const phase: ChatPhase = isOpen ? (isStop ? 'stoppedByPerson' : 'awaitingReply') : 'finished'
        m.phase = phase
        m.phaseAt = now
        // The turn that took the answer is over (until then the chat worked, whatever its old list says), or the person stopped it.
        if (isStop || m.asked === 'answered') m.asked = null
        // Points open and nothing of Claude's own running: from now it waits on the person.
        m.waitFrom = isOpen && !isAnyWorkRunning(m) ? now : null
        for (const p of m.points) if (p.state === 'pending') p.seenAt = null
        return true
      })
      void logSurfaces($)
      // Claude stopping changes what the band shows (a finished list goes; Claude's part stops moving), and the app
      // does not draw it again by itself once the list finished a while ago: ask now, and again when a list finished
      // moments ago has had its time.
      $.ui.invalidate('ui.render')
      $.clock.after(LINGER_MS + 500, () => $.ui.invalidate('ui.render'))
    }
    return ended
  })

  // The reply suggested in the message box: the terminal says so itself, the desktop app only by its helper's end.
  on('prompt.suggest', async ($, e, next) => {
    if (e.origin.kind === 'suggestion') await mutate($, m => noteReply(m, e.text))
    return next(e)
  }).catch(($, e, next) => next(e))
  on('classic.SubagentStop', async ($, e, next) => {
    if (!e.agent_type) await mutate($, m => noteReply(m, e.last_assistant_message))
    return next(e)
  }).catch(($, e, next) => next(e))

  on('session.append', async ($, e, next) => {
    const stored = await next(e)
    const text = blockText((e.message as { content?: unknown }).content)
    if (text.includes('<task-id>')) endFromNotification($, text)
    return stored
  }).catch(($, e, next) => next(e))

  // A click on the band hands its focus ring to the button clicked, and a hover box stays up while the ring is inside
  // its button. Where no terminal draws the band, its buttons are pointer-only, so the person's ring stays off them; the
  // terminal keeps walking them with Tab and the arrows. (Scrolling after a click is scrollAnchor's part.)
  on('ui.focus', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.origin.kind !== 'person' || !e.element) return next(e)
    const surfaces = await $.session.surfaces()
    return surfaces.length > 0 && !surfaces.includes('terminal') ? { deny: 'PulseWise: pointer-only buttons keep no focus' } : next(e)
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => drawBand($, e, next))
}
