// PulseWise · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Holds: a point of the list in figures: its share of the bar, its count, its sub-tasks, its background job, how long it should take and has left.
// Needs: model, points-match, tell-briefs, work-times.
// Gives: pointWeight, subViews, subFraction, subForm, countJob, carriedFraction, pointLeft, pointLeast, jobStatus, hasOtherParts, mainLeft, workLeft, isStoppedByPerson, isWaitingForReply, isAsking, needsPerson.

import type { Model, Point, SubTask, Task } from '../types'

import { averageDone, isAnyWorkRunning, isHeld, mean, ownNow, pointTasks, sourceOf } from './model'
import { nameFit, nameWords, workFit } from './points-match'
import { bareName } from './tell-briefs'
import { fmt, leastLeft, leftText, stepFraction, taskFraction, taskLeft, taskStatus, taskWeight } from './work-times'

// What a point's first word says about its length, before its real time is known: an answer, a check, a rename or a
// reply is quick; building, rendering, writing or fixing is long. Anything else takes this chat's typical length.
const QUICK_WORDS = new Set([
  'answer', 'reply', 'explain', 'tell', 'report', 'summarise', 'summarize', 'confirm', 'ask', 'rename', 'move', 'open',
  'show', 'list', 'send', 'wrap', 'note', 'decide', 'agree', 'pick', 'choose', 'trash', 'delete', 'remove', 'restart',
  'reload', 'commit', 'push', 'post', 'close', 'mark', 'log', 'look', 'check', 'read',
])
const LONG_WORDS = new Set([
  'build', 'render', 'make', 'write', 'create', 'design', 'implement', 'rebuild', 'redesign', 'refactor', 'animate',
  'rig', 'cut', 'source', 'research', 'draw', 'port', 'migrate', 'test', 'fix', 'redo', 'rewrite', 'develop', 'train',
])

/**
 * How long a point not yet done is expected to take: Claude's own estimate for it (the estimate tool), as PulseWise
 * corrected it by how past estimates turned out, or as sent before there are enough of those; a point with no estimate,
 * by its first word, scaled by this chat's own pace. So a point not started is drawn as big as the work Claude expects
 * in it, not as big as the points that happened to finish first.
 */
export function expectedMs(m: Model, p: Point): number {
  const minutes = p.correctedMin ?? p.estimateMin
  if (minutes != null && minutes > 0) return Math.max(1000, minutes * 60_000)
  const average = averageDone(m)
  const first = (p.name.trim().split(/\s+/)[0] ?? '').toLowerCase().replace(/[^a-z]/g, '')
  if (QUICK_WORDS.has(first)) return Math.min(45_000, Math.max(5000, average * 0.3))
  if (LONG_WORDS.has(first)) return Math.max(60_000, average * 1.5)
  return average
}

/** Stopped by the person with points still open: Claude's own part stands still until its next turn. */
export const isStoppedByPerson = (m: Model) => m.phase === 'stoppedByPerson' && m.points.some(p => p.state !== 'done')

/**
 * Its turn not running and points still open, not stopped by the person: Claude waits for a reply (when nothing of
 * its own runs to wake it).
 */
export const isWaitingForReply = (m: Model) =>
  m.phase !== 'working' && m.phase !== 'stoppedByPerson' && m.points.some(p => p.state !== 'done') && !isAnyWorkRunning(m)

/** Claude asked the person something they haven't answered: wrap_up's question, or one it is stopped on now. */
export const isAsking = (m: Model) => m.asked === 'open' || isWaitingOnPerson(m)

/**
 * The one rule for a chat that waits for the person, with or without a list: the band's waiting row, the other chats' rows,
 * PulseWise Live and PulseWise Go (through `needsInput` in the chat's file) all go by it. A question stands until it is
 * answered; points only left open ask for ASKS_FOR_MS (fadeAsk).
 */
export const needsPerson = (m: Model) => isAsking(m) || (isWaitingForReply(m) && !isAtRest(m))

/**
 * What Claude's own held part says: stopped, waiting for a reply, or (its turn over while its work goes on) running in
 * the background, so the person knows Claude isn't mid-turn.
 */
export const heldWords = (m: Model) => (m.phase === 'stoppedByPerson' ? 'stopped' : isBackgroundOpen(m) ? 'running in the background' : 'waiting for your reply')

/** Work goes on between turns: a job, agent or command running, or a point wrap_up left open for its work (wrapUp). */
const isBackgroundOpen = (m: Model) => isAnyWorkRunning(m) || m.points.some(p => p.wrappedAt != null && p.state !== 'done')

/** Claude's turn over with points open and nothing going on between turns: the list waits on the person, no time left counting down. */
export const isListWaiting = (m: Model) => m.phase === 'awaitingReply' && !isBackgroundOpen(m)

/**
 * Claude's turn over with only short counts of its own left open, and the person asked nothing (m.isLeft), or points
 * left open that asked for the person long enough (m.isFaded): the list waits on nobody, so it leaves the bar at its last
 * count. It is back while Claude works again.
 */
export const isAtRest = (m: Model) => (!!m.isLeft && m.phase === 'awaitingReply') || !!m.isFaded

/** A count Claude sent that still has pieces to go. */
export const isCountOpen = (p: Point) => !!p.count && !p.count.none && p.count.done < p.count.total

/** Claude's own counted share of a point, 0..1, or null when it sent no count (or said the point can't be counted). */
export const countFraction = (p: Point | undefined) =>
  p?.count && !p.count.none ? Math.min(1, p.count.done / Math.max(1, p.count.total)) : null

/** A point's count in words ("2 / 5 edits"), or null without one. */
export const countText = (p: Point | undefined) => (p?.count && !p.count.none ? `${p.count.done} / ${p.count.total}${p.count.unit ? ` ${p.count.unit}` : ''}` : null)

/** Claude's count for a point in words ("Claude · 2 / 5 edits"), or null without one. */
export const countWords = (p: Point | undefined) => {
  const text = countText(p)
  return text ? `Claude · ${text}` : null
}

/**
 * Claude's count stands aside for the point's background work, as if it sent none, when that work is what it counts:
 * Claude's turn waits on the point's running work with a count that never went past 0, or its count's total is the
 * steps of the point's one stepped job. Its own part would only sit still at its count and drag the beat down.
 */
function isCountBesideJobs(m: Model, index: number): boolean {
  const p = m.points[index]
  if (!p?.count || p.count.none) return false
  const tasks = pointTasks(m, index)
  if (!tasks.length) return false
  // A point handed to an agent whose job reports its steps: the job is the point's progress, and a plain count of
  // Claude's for the same work would only sit beside it as a second, stale part.
  if (tasks.some(t => isReportingAgent(m, t))) return true
  const isWaitingOnIt = m.phase === 'awaitingReply' && tasks.some(t => t.state === 'running')
  if (isWaitingOnIt && (p.count.peak ?? p.count.done) === 0) return true
  const single = tasks.length === 1 ? tasks[0] : undefined
  const steps = single ? sourceOf(m, single).steps.length : 0
  return steps > 1 && p.count.total === steps
}

/** An agent of the point whose own progress job reports (sourceOf finds one): its steps are the point's parts. */
export const isReportingAgent = (m: Model, t: Task) => t.kind === 'agent' && sourceOf(m, t) !== t

/** A job that counts things of its own: one of its steps has a total. */
export const jobCounts = (t: Task) => t.steps.some(s => s.total != null && s.total > 0)

/** Two units that can name the same things: equal, or one not given (a share in % never counts items). */
const isSameUnit = (a: string | null | undefined, b: string | null | undefined) => a !== '%' && b !== '%' && (!a || !b || a.toLowerCase() === b.toLowerCase())

/**
 * The point's one helper job that does the same work as Claude's plain count (a count with no sub-tasks): a job with no
 * count of its own (its command prints no N/M, one step at most), or one with a step counting the same total in the same
 * unit. One piece of work shows once: that job carries the count as the point's one part, with its own count once it
 * has one and Claude's until then, never as a second part beside Claude's. Null when no job fits, or several do.
 */
export function countJob(m: Model, index: number): Task | null {
  const p = m.points[index]
  const c = p?.count
  if (!p || !c || c.none || p.subs?.length) return null
  const same = pointTasks(m, index).filter(
    t => t.kind === 'job' && ((!jobCounts(t) && t.steps.length <= 1) || t.steps.some(s => s.total === c.total && isSameUnit(s.unit, c.unit))),
  )
  return same.length === 1 ? (same[0] as Task) : null
}

/** How far a point's carrying job is (countJob): done when it ended well, else its own count, else Claude's. */
export function carriedFraction(m: Model, index: number, job: Task): number {
  if (job.state === 'done') return 1
  return (jobCounts(job) ? taskFraction(job) : null) ?? countFraction(m.points[index]) ?? 0
}

/** A carrying job's status: its own while it counts or has ended, else Claude's count with the job's running time. */
export function carriedStatus(m: Model, index: number, job: Task, now: number): string {
  if (jobCounts(job) || job.state !== 'running') return jobStatus(m, job, now)
  return `${countText(m.points[index]) ?? '0'} · running ${fmt(now - job.started)}`
}

/** Claude's counted share of a point as the bar draws it: null when it sent no count or its count stands aside. */
export const ownFraction = (m: Model, index: number) => {
  const p = m.points[index]
  // With sub-tasks, Claude's part is all of them, the ones its jobs fill included (subFraction).
  if (p?.subs?.length) return subFraction(m, index)
  // A job doing the same work carries the count: the point's one part (countJob).
  const carrier = countJob(m, index)
  if (carrier) return carriedFraction(m, index, carrier)
  return isCountBesideJobs(m, index) ? null : countFraction(p)
}

/** One of a point's sub-tasks as the bar shows it: as Claude listed it (`s`), with the job that fills it (`task`). */
export type SubView = { name: string; s: SubTask | null; task: Task | null; step?: number }

/**
 * A point's sub-tasks with its background work matched in: each job or agent of the point fills the sub-task named
 * like it (its best fit, each sub-task taken once), and one that no sub-task names joins as a sub-task of its own
 * (`s` null). Empty for a point with no sub-tasks.
 */
export function subViews(m: Model, index: number): SubView[] {
  const kept = drawing?.m === m ? drawing.views.get(index) : undefined
  if (kept) return kept
  const subs = m.points[index]?.subs ?? []
  if (!subs.length) return []
  const views: SubView[] = subs.map(s => ({ name: s.name, s, task: null }))
  for (const t of pointTasks(m, index)) {
    // A job fills the free sub-task it fits best, on one telling word or more (a looser fit than isSameWork: the
    // sub-task is already the point's own, so a job's name need only point to it).
    let best = -1
    let bestFit = 0
    views.forEach((v, j) => {
      if (v.task || !v.s) return
      const fit = workFit(t.name, v.name)
      if (fit > bestFit) {
        best = j
        bestFit = fit
      }
    })
    const found = views[best]
    if (found) {
      found.task = t
      continue
    }
    // A job whose steps are the point's sub-tasks (named after them, as its brief's lines ask) fills each one with its
    // step, so a sub-task is drawn once, as the segment its step moves, never again in the list under the bar. Every
    // step must name a free sub-task; else the job stays a part of its own.
    const steps = sourceOf(m, t).steps
    if (steps.length > 1) {
      const picks: number[] = []
      for (const st of steps) {
        let pick = -1
        let fit = 0
        views.forEach((v, j) => {
          if (v.task || !v.s || picks.includes(j)) return
          const f = workFit(st.name, v.name)
          if (f > fit) {
            pick = j
            fit = f
          }
        })
        if (pick < 0) break
        picks.push(pick)
      }
      if (picks.length === steps.length) {
        picks.forEach((j, i) => {
          const v = views[j]
          if (v) Object.assign(v, { task: t, step: i })
        })
        continue
      }
    }
    views.push({ name: t.name, s: null, task: t })
  }
  if (drawing?.m === m) drawing.views.set(index, views)
  return views
}

// The model a draw reads (the stored one, which mutate never changes in place: it works on a copy) and its points'
// sub-task views, worked out once for the whole draw instead of again by each part of the band that asks.
let drawing: { m: Model; views: Map<number, SubView[]> } | null = null

/** A reload starts from a clean slate: no draw's views are kept. */
export function resetDrawing() {
  drawing = null
}

/** A new draw begins: its sub-task views are worked out once. */
export function setDrawing(draw: typeof drawing) {
  drawing = draw
}

/** How far one listed sub-task is: its job's progress once a job fills it (or Claude's count, if that is further). */
export function subViewFraction(m: Model, v: SubView): number {
  const s = v.s
  const own = !s ? 0 : s.none ? (s.finished ? 1 : 0) : Math.min(1, s.done / Math.max(1, s.total))
  if (!v.task) return own
  const step = v.step !== undefined ? sourceOf(m, v.task).steps[v.step] : undefined
  if (step) return Math.max(own, stepFraction(step))
  const job = v.task.state === 'done' ? 1 : v.task.state === 'failed' ? 0 : (taskFraction(sourceOf(m, v.task)) ?? 0)
  return Math.max(own, job)
}

/** The average of the minutes Claude gave a point's sub-tasks (`min`), or null where it gave none. */
export function subMinAverage(subs: readonly SubTask[]): number | null {
  const given = subs.flatMap(s => (s.min ? [s.min] : []))
  return given.length ? mean(given) : null
}

/**
 * A sub-task's share of its point: Claude's minutes for it where given, the given ones' average where not (`average`,
 * subMinAverage); with none given, its pieces (one for a part with no count), as before minutes were sent.
 */
export const subWeight = (s: SubTask, average: number | null) => (average !== null ? (s.min ?? average) : s.none ? 1 : Math.max(1, s.total))

/** Claude's part of a point with sub-tasks: its listed sub-tasks, each by its share (subWeight), the ones jobs fill included. */
export function subFraction(m: Model, index: number): number {
  const average = subMinAverage(m.points[index]?.subs ?? [])
  let sum = 0
  let all = 0
  for (const v of subViews(m, index)) {
    if (!v.s) continue
    const weight = subWeight(v.s, average)
    sum += weight * subViewFraction(m, v)
    all += weight
  }
  return all ? sum / all : 0
}

// One of Claude's tool calls running longer than this with its count unchanged (a slow upload, publish or render):
// Claude's counted part is drawn as it stood when that call began, so the beat doesn't sink during the one call.
const LONG_CALL_MS = 30_000

/**
 * The moment Claude's counted part of a point is projected from (its time so far, stretched by its count): its own
 * now, or, while one of its calls has run over LONG_CALL_MS with the count unchanged as long, that call's start (or
 * the count's, when the count came just after it).
 */
export function projectedFrom(m: Model, p: Point, now: number): number {
  const own = ownNow(m, now)
  const at = p.count?.at
  if (at == null || isHeld(m) || own - at <= LONG_CALL_MS) return own
  const long = (m.actions ?? []).find(a => !a.isWaiting && own - a.started > LONG_CALL_MS)

  return long ? Math.max(long.started, at) : own
}

/**
 * A point's share of the time: its real time once done; while it runs, its time so far stretched by Claude's count
 * (once a little of it is done), else what it is expected to take.
 */
export function pointWeight(m: Model, index: number, now: number): number {
  const p = m.points[index]
  if (!p) return averageDone(m)
  const expected = expectedMs(m, p)
  const start = p.started ?? p.seenAt ?? null
  if (start === null) return expected
  const own = ownNow(m, now)
  const f = ownFraction(m, index)
  const isOpen = p.state === 'running' || p.seenAt != null
  const from = projectedFrom(m, p, now)
  let end =
    p.ended ??
    (isHeld(m) ? own : isOpen && f !== null && f >= 0.03 ? Math.max(from, start + (from - start) / f) : isOpen ? Math.max(own, start + expected) : own)
  for (const t of pointTasks(m, index)) end = Math.max(end, t.started + taskWeight(t, now))
  return Math.max(1000, end - start)
}

/** An agent's model as a short tag, by its family ("fable" or "claude-fable-5-2" gives "Fable"); '' when unknown. */
export function modelTag(agentModel: string | null | undefined): string {
  const word = /(fable|opus|sonnet|haiku)/i.exec(agentModel ?? '')?.[1] ?? (/^[a-z]+$/i.test(agentModel ?? '') ? (agentModel as string) : '')
  return word ? `${word[0]?.toUpperCase() ?? ''}${word.slice(1).toLowerCase()}` : ''
}

/** The sub-task a job fills (subViews), by the name it was listed under; null when no sub-task names it. */
export function filledName(m: Model, t: Task): string | null {
  if (t.point < 0) return null
  return subViews(m, t.point).find(v => v.s && v.task?.id === t.id)?.name ?? null
}

/**
 * How a beat's readout names the one piece of work running in it: an agent named like its point says so once
 * ("Agent (Fable)"), else with its own name ("Agent (Fable): Check the pack"); other work by its name.
 */
export function workName(t: Task, pointName: string): string {
  if (t.kind !== 'agent') return t.name
  const tag = modelTag(t.model)
  const label = `Agent${tag ? ` (${tag})` : ''}`
  const own = bareName(t.name)
  return nameFit(nameWords(own), nameWords(pointName)) >= 1.75 ? label : `${label}: ${own}`
}

/** Work's time left, and the job or agent it is measured on. */
export type WorkLeft = { ms: number; task: Task }

/** A running task's time left as a point or the list may use it: only a measured one (taskLeft) where `isSolidOnly`. */
export function workLeft(m: Model, t: Task, now: number, isSolidOnly: boolean): WorkLeft | null {
  const left = taskLeft(sourceOf(m, t), now)
  return left && (left.isSolid || !isSolidOnly) ? { ms: left.ms, task: t } : null
}

/** The least a point's running work can still take (leastLeft), and what it is measured on; null where none can tell. */
export function pointLeast(m: Model, index: number, now: number): WorkLeft | null {
  const lefts = pointTasks(m, index).map(t => ({ ms: leastLeft(sourceOf(m, t), now), task: t }))
  return lefts.reduce<WorkLeft | null>((a, b) => (b.ms > (a?.ms ?? 0) ? b : a), null)
}

/** True for a rough time left (taskLeft) of work in a point Claude estimated: the estimate says it better, so it never shows. */
export function isRoughBesideEstimate(m: Model, t: Task, now: number): boolean {
  return !!m.points[t.point]?.eta && taskLeft(sourceOf(m, t), now)?.isSolid === false
}

/** A task's status in words, with its time left unless the point's estimate says it better (isRoughBesideEstimate). */
export const jobStatus = (m: Model, t: Task, now: number) => taskStatus(sourceOf(m, t), now, !isRoughBesideEstimate(m, t, now))

/** The longest of these, when every one can tell; else null. */
const longest = (lefts: (WorkLeft | null)[]) =>
  lefts.length && lefts.every(left => left !== null) ? (lefts as WorkLeft[]).reduce((a, b) => (b.ms > a.ms ? b : a)) : null

/** A point's time left: the longest of its running work, when every running part can tell; else null. */
export const pointLeft = (m: Model, index: number, now: number, isSolidOnly = false): WorkLeft | null =>
  longest(pointTasks(m, index).filter(t => t.state === 'running').map(t => workLeft(m, t, now, isSolidOnly)))

/** True for a point with listed parts still to do that none of its background work does: a job's time is not the point's. */
export const hasOtherParts = (m: Model, index: number) => subViews(m, index).some(v => v.s !== null && !isSubDone(v.s) && (!v.task || v.task.state === 'failed'))

/**
 * The whole bar's time left, only when all the work still to do can tell: every unfinished point has running work
 * that counts (a point not started, or Claude's own work alone, has no estimate). Without a list, every running task.
 * A list Claude estimated goes only by measured times: a rough one never replaces the estimate, nor does a job doing one
 * part of a point whose other parts are still to do (hasOtherParts).
 */
export function mainLeft(m: Model, now: number): WorkLeft | null {
  const isSolidOnly = !!m.list?.eta
  if (!m.points.length) return longest(m.tasks.filter(t => t.state === 'running' && !t.coveredBy && !t.owner && !t.waits).map(t => workLeft(m, t, now, isSolidOnly)))
  const points = m.points.flatMap((p, i) => (p.state !== 'done' || pointTasks(m, i).some(t => t.state === 'running') ? [isSolidOnly && hasOtherParts(m, i) ? null : pointLeft(m, i, now, isSolidOnly)] : []))
  return longest([...points, ...otherTasks(m).filter(one => one.state === 'running').map(t => workLeft(m, t, now, isSolidOnly))])
}

/** The whole list's percentage, and its time left when known. */
export const mainRight = (pct: number, left: number | null) => (left !== null && pct < 100 ? `${pct}% · ${leftText(left)}` : `${pct}%`)

export const otherTasks = (m: Model) => m.tasks.filter(t => t.point === -1 && !t.coveredBy && !t.owner && !t.service)

/** True while Claude is stopped on a question to the person: nothing it reads can move until they answer. */
export const isWaitingOnPerson = (m: Model) => (m.actions ?? []).some(a => a.isWaiting)

/** A sub-task's count in words ("1 / 2 changes"), "done" for a finished one with no count, '' for an open one with none. */
export const subValue = (s: SubTask) => (s.none ? (s.finished ? 'done' : '') : `${s.done} / ${s.total}${s.unit ? ` ${s.unit}` : ''}`)

// A point's sub-tasks are drawn as a bar when their work takes a while and moves on it: all counted in one unit, each
// with SUB_BAR_PIECES pieces or more, and the point estimated at SUB_BAR_MIN minutes or more (with no estimate, at
// least SUB_BAR_ALL pieces in all). Short ones are a list with their counts; ones that can't be counted, their names.
const SUB_BAR_PIECES = 2
const SUB_BAR_MIN = 2
const SUB_BAR_ALL = 6

/** A sub-task done: all its pieces counted, or (one with no count) marked finished. */
export const isSubDone = (s: SubTask) => (s.none ? !!s.finished : s.total > 0 && s.done >= s.total)

/** The one unit a point's counted sub-tasks share (null where none was given), or undefined when they differ. */
export function subUnit(subs: SubTask[]): string | null | undefined {
  const units = new Set(subs.flatMap(s => (s.unit ? [s.unit.toLowerCase()] : [])))
  return units.size > 1 ? undefined : (subs.find(s => s.unit)?.unit ?? null)
}

/**
 * How a point's sub-tasks are drawn in its opened beat: a bar, a list with counts, names only; null without any, or
 * with one alone (it is the beat's own count, drawn as its bar: a one-line list would only repeat the readout).
 */
export function subForm(p: Point): 'bar' | 'list' | 'names' | null {
  const subs = p.subs ?? []
  if (subs.length < 2) return null
  if (subs.every(s => s.none)) return 'names'
  if (subs.some(s => s.none || s.total < SUB_BAR_PIECES) || subUnit(subs) === undefined) return 'list'
  const minutes = p.correctedMin ?? p.estimateMin ?? null
  const pieces = subs.reduce((a, s) => a + s.total, 0)
  return (minutes !== null ? minutes >= SUB_BAR_MIN : pieces >= SUB_BAR_ALL) ? 'bar' : 'list'
}
