// PulseWise · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Holds: Claude's count and estimate tools: a point's count, its sub-tasks, a job's end, minutes and heading.
// Needs: chat, list, list-timeleft, list-timelog, list-turnend, model, points, secrets, work-jobs, work-tasks, work-times, writer.
// Gives: applyCount, applyEstimate, applyWork.

import type { Model, Point, PointCount, SubTask } from '../types'

import { chatTitle, folderName, project } from './chat'
import { hasCountedWork } from './list'
import { correctedList, correctedPoint, etaLines, listTimes, modelName, ratiosFrom } from './list-timelog'
import { listTimeLeft } from './list-timeleft'
import { barState } from './list-turnend'
import { HEADING_LIMIT, isFinal, labelOf, NAME_LIMIT, pointTasks, sourceOf } from './model'
import type { Effect } from './model'
import { isReportingAgent, isSubDone, subForm, subUnit } from './points'
import { scrubSecrets } from './secrets'
import { carrierText } from './work-jobs'
import { endTask } from './work-tasks'
import { leftText } from './work-times'
import { LIST_LOST } from './writer'

/** Claude's word on background work (the count tool's `work`): it keeps running off the bar, or its work is done. */
export function applyWork(m: Model, input: Record<string, unknown>, now: number, fx: Effect[]): string {
  const wanted = String(input.work).trim().toLowerCase()
  const open = m.tasks.filter(one => !isFinal(one) && !one.coveredBy)
  const t =
    open.find(one => one.name.toLowerCase() === wanted || labelOf(m, one.name).toLowerCase() === wanted) ??
    open.find(one => one.name.toLowerCase().includes(wanted))
  if (!t) return `No background work named "${String(input.work)}" is running.`
  if (input.finished === true) {
    endTask(m, t, true, now, fx)
    return `"${t.name}": done.`
  }
  if (input.service === true) {
    t.service = true
    return `"${t.name}": kept running, off the bar.`
  }
  return 'With work, send service: true (it keeps running) or finished: true (its work is done).'
}

/**
 * A point's count from its sub-tasks: their pieces summed when all are counted in one unit, else how many of them are
 * done (unit "sub-tasks"). The rest of the bar reads it like any count Claude sends.
 */
function subCount(p: Point, now: number, call: number) {
  const subs = p.subs ?? []
  if (!subs.length) return
  const unit = subs.every(s => !s.none) ? subUnit(subs) : undefined
  const isSummed = unit !== undefined
  const done = isSummed ? subs.reduce((a, s) => a + s.done, 0) : subs.filter(isSubDone).length
  const total = isSummed ? subs.reduce((a, s) => a + s.total, 0) : subs.length
  const peak = Math.max(done, p.count && !p.count.none ? (p.count.peak ?? p.count.done) : 0)
  p.count = { done, total, unit: isSummed ? unit : 'sub-tasks', at: now, call, peak }
}

/** A sub-task's name as sent, kept: spaces evened out, any code in it put as "[code]". */
const subName = (raw: Record<string, unknown>) => scrubSecrets(String(raw.name ?? '').trim().replace(/\s+/g, ' '))

/** One sub-task's count (`raw`: name, done, total, unit, none, finished), applied to point `p`; an error, or ''. */
function applySub(p: Point, raw: Record<string, unknown>, now: number): string {
  const name = subName(raw)
  if (!name) return 'Give each sub-task a name.'
  // Never cut short: a long name is sent back for a shorter one.
  if (name.length > NAME_LIMIT) return `"${name}" is ${name.length} characters: name sub-tasks in ${NAME_LIMIT} or fewer, the telling words first.`
  const given = typeof raw.unit === 'string' ? raw.unit.trim() : ''
  if (given && STEP_UNIT.test(given)) return stepUnitText(given)
  const subs = (p.subs ??= [])
  let s = subs.find(one => one.name.toLowerCase() === name.toLowerCase())
  if (!s) {
    s = { name, done: 0, total: 0, unit: null, at: now }
    subs.push(s)
  }
  // Its minutes, where sent: its share of the point (subWeight); kept until sent again.
  if (Number(raw.min) > 0) s.min = Number(raw.min)
  if (raw.none === true || (s.none && raw.total === undefined)) {
    Object.assign(s, { done: 0, total: 0, none: true, finished: raw.finished === true || !!s.finished, at: now })
    return ''
  }
  const total = Math.round(Number(raw.total ?? s.total))
  if (!(total >= 1)) return `Give "${name}" a total (how many pieces it has), or none: true if it can't be counted.`
  const done = raw.finished === true ? total : Math.min(total, Math.max(0, Math.round(Number(raw.done ?? s.done)) || 0))
  const unit = typeof raw.unit === 'string' && raw.unit.trim() ? raw.unit.trim().slice(0, 24) : s.unit
  // A counted one is done by its count alone: `finished` is kept only for ones with no count.
  Object.assign(s, { done, total, unit, none: false, at: now })
  delete s.finished
  return ''
}

/**
 * A point's sub-tasks after a count, in the order they happen. A `subs` list is the whole list, in its order: earlier
 * ones it leaves out go, but one already under way (counted done or finished) stays, first, and the reply says so.
 * One added by itself goes before those not started yet (a rerun found midway comes before the install still ahead).
 */
function orderSubs(before: string[], subs: SubTask[], sent: string[], isList: boolean): SubTask[] {
  const at = (names: string[], s: SubTask) => names.indexOf(s.name.toLowerCase())
  if (isList) {
    const begun = subs.filter(s => at(sent, s) < 0 && (s.done > 0 || s.finished))
    return [...begun, ...subs.filter(s => at(sent, s) >= 0).sort((a, b) => at(sent, a) - at(sent, b))]
  }
  const kept = subs.filter(s => at(before, s) >= 0)
  const added = subs.filter(s => at(before, s) < 0)
  const ahead = kept.findIndex(s => !s.finished && s.done === 0)
  return ahead < 0 ? [...kept, ...added] : [...kept.slice(0, ahead), ...added, ...kept.slice(ahead)]
}

/** Claude's counts for a point's sub-tasks (the count tool's `sub` or `subs`), applied; returns the reply Claude reads. */
function applySubs(m: Model, n: number, input: Record<string, unknown>, now: number): string {
  const p = m.points[n - 1] as Point
  const given = Array.isArray(input.subs) ? input.subs.map(one => (one && typeof one === 'object' ? (one as Record<string, unknown>) : { name: one })) : [{ ...input, name: input.sub }]
  const isList = Array.isArray(input.subs)
  const notes: string[] = []
  // {point, sub, remove: true}: that sub-task leaves the list.
  if (!isList && input.remove === true) {
    const name = subName({ name: input.sub }).toLowerCase()
    const had = (p.subs ?? []).length
    p.subs = (p.subs ?? []).filter(s => s.name.toLowerCase() !== name)
    notes.push(p.subs.length < had ? `Removed "${String(input.sub).trim()}".` : `No sub-task "${String(input.sub).trim()}" to remove.`)
  }
  const before = (p.subs ?? []).map(s => s.name.toLowerCase())
  const errors = input.remove === true ? [] : given.map(raw => applySub(p, raw, now)).filter(Boolean)
  const sent = given.map(raw => subName(raw).toLowerCase())
  // A list with a name sent back for a fix replaces nothing yet: the old list stands until the whole new one is taken.
  if (p.subs && input.remove !== true) {
    const replacing = isList && !errors.length
    const left = replacing ? p.subs.filter(s => !sent.includes(s.name.toLowerCase())) : []
    p.subs = orderSubs(before, p.subs, sent, replacing)
    const stayed = left.filter(s => p.subs?.includes(s))
    if (left.length > stayed.length) notes.push(`Replaced the list: ${left.filter(s => !stayed.includes(s)).map(s => `"${s.name}"`).join(', ')} gone.`)
    if (stayed.length) notes.push(`Kept ${stayed.map(s => `"${s.name}"`).join(', ')} (already under way): drop one with {point, sub: <name>, remove: true}.`)
  }
  if (p.subs && !p.subs.length) delete p.subs
  const was = p.count && !p.count.none ? p.count : null
  subCount(p, now, m.calls ?? 0)
  noteMoved(p, was, m.calls ?? 0)
  markCounted(p, now)
  const subs = p.subs ?? []
  const form = subForm(p)
  const c = p.count
  // Sub-tasks counted in different units count as sub-tasks done: "over N sub-tasks" would say it twice. One alone is
  // the point's own count.
  const over = c?.unit === 'sub-tasks' || subs.length < 2 ? '' : ` over ${subs.length} sub-tasks`
  const head = c ? `Point ${n}: ${c.done} / ${c.total}${c.unit ? ` ${c.unit}` : ''}${over}${form ? `, shown as ${form === 'bar' ? 'a bar' : form === 'list' ? 'a list' : 'names'}` : ''}.` : ''
  notes.unshift(...errors)
  // A point laid out as one part: no list under its beat, so it may as well be counted as one kind of piece.
  if (Array.isArray(input.subs) && subs.length === 1)
    notes.push('One part alone is the point\'s own count, with no list under its beat: list two or more things, or count it as one kind of piece ({point, done, total, unit}).')
  return [head, ...notes].filter(Boolean).join(' ')
}

/** Claude's count for a point (the count tool), applied; returns the short reply Claude reads. */
export function applyCount(m: Model, input: Record<string, unknown>, now: number, fx: Effect[]): string {
  if (typeof input.work === 'string' && input.work.trim()) return applyWork(m, input, now, fx)
  const n = Number(input.point)
  const p = Number.isInteger(n) ? m.points[n - 1] : undefined
  if (!p) return m.points.length ? `No point ${String(input.point)}: the list has ${m.points.length} (numbered from 1).` : LIST_LOST
  const call = m.calls ?? 0
  // A later turn counts again: the list is at work, no longer left (isAtRest).
  if (m.wrapTurn !== m.turn) m.isLeft = false
  if ((typeof input.sub === 'string' && input.sub.trim()) || Array.isArray(input.subs)) return applySubs(m, n, input, now)
  if (input.none === true) {
    p.count = { done: 0, total: 0, unit: null, at: now, call, none: true }
    markCounted(p, now)
    const why = typeof input.why === 'string' && input.why.trim()
    return why ? `Point ${n}: no count (${input.why as string}). Once it can be split, lay out its parts (the code read, the cause by name, the fix, its tests).` : `Point ${n}: no count. A point is counted unless its work can't be sized up front; say why with why: "…".`
  }
  // A point an agent's reporting job works on is counted by that job: a plain count of Claude's would compete with it.
  const reporting = pointTasks(m, n - 1).find(t => t.state === 'running' && isReportingAgent(m, t))
  if (reporting && !p.subs?.length)
    return `Point ${n} is counted by its agent's progress job "${sourceOf(m, reporting).name}" (its steps are the point's parts), so this count was not taken. Work of your own beside it goes in as sub-tasks ({point, subs: [...]}, one named like the job).`
  // A tick with no total ({point, done}) keeps the total the point was last given.
  const known = p.count && !p.count.none ? p.count.total : 0
  const total = input.total == null || input.total === '' ? known : Math.round(Number(input.total))
  if (!(total >= 1)) return 'Give total: how many pieces the point has (or none: true).'
  const done = Math.min(total, Math.max(0, Math.round(Number(input.done ?? 0)) || 0))
  const unit = typeof input.unit === 'string' && input.unit.trim() ? input.unit.trim().slice(0, 24) : (p.count?.unit ?? null)
  if (unit && STEP_UNIT.test(unit)) return stepUnitText(unit)
  const was = p.count && !p.count.none ? p.count : null
  const peak = Math.max(done, was ? (was.peak ?? was.done) : 0)
  p.count = { done, total, unit, at: now, call, peak }
  noteMoved(p, was, call)
  markCounted(p, now)
  return `Point ${n}: ${done} / ${total}${unit ? ` ${unit}` : ''}.${carrierText(m, n - 1)}${barState(m, now)}`
}

/** A count that moved (more done, or a new total) restarts the stalled-part watch (stallNote). */
function noteMoved(p: Point, was: PointCount | null, call: number) {
  const c = p.count
  if (!c || c.none) return
  if (!was || c.done > was.done || c.total !== was.total) p.movedCall = call
}

// Units that count the work's own stages, never the things worked on: sent back, with what to send in their place.
const STEP_UNIT = /^(steps?|stages?|phases?|parts?)\b/i
const stepUnitText = (unit: string) =>
  `"${unit}" counts the work's own stages, so this count was not taken. Send it again with unit set to the things worked on, plural (for example "files", "clips", "checks", "renders").`

/**
 * A point Claude just counted: active now, and (counted before the list marked it) under way from now. A point not yet
 * started whose count only lays it out (nothing done) stays as it was: its beat stays still and its work goes nowhere.
 */
function markCounted(p: Point, now: number) {
  if (p.state === 'pending' && !hasCountedWork(p)) return
  p.activeAt = now
  if (p.state === 'pending' && p.seenAt == null) p.seenAt = now
}

/** Claude's estimate for the list (the estimate tool), applied; returns the short reply Claude reads. */
export function applyEstimate(m: Model, input: Record<string, unknown>, now: number): string {
  if (!m.points.length || !m.list) return LIST_LOST
  // The request the list is for, shown over the pulse on one line: never cut short, a long one is sent back.
  const given = typeof input.heading === 'string' ? scrubSecrets(input.heading.trim().replace(/\s+/g, ' ')) : ''
  const heading = given.length <= HEADING_LIMIT ? given : ''
  if (heading) m.list.heading = heading
  const named = heading
    ? ` Heading: "${heading}".`
    : given
      ? ` The heading is ${given.length} characters: send one of ${HEADING_LIMIT} or fewer.`
      : m.list.heading
        ? ''
        : " Send the list's heading too (heading: the request in a few words)."
  const minutes = Number(input.minutes)
  if (!(minutes > 0)) return given ? named.trim() : 'Give minutes: your estimate for the whole list (and its heading).'
  const round = (x: number) => Math.round(x * 10) / 10
  // Never corrected down to 0, which would read as nothing left ("over the estimate").
  const rounded = (x: number, corrected: number) => (round(x) > 0 ? Math.max(0.1, round(corrected)) : 0)
  const each = Array.isArray(input.points) ? input.points : []
  // A list estimated already takes the time still to go, from now. With points added or replaced since (hasGrown) that is
  // its plan's estimate: corrected like a first one, and logged beside it. With the points as they were it is a refresh:
  // it moves only the time left (eta), shown as Claude gives it (the figure it tells the person), and is not logged.
  // Nudge asks for the time left on any list: on one never estimated it moves only that, and is no first estimate to log.
  const isLater = m.list.estimateMin != null || input.refresh === true
  const isRefresh = isLater && (m.list.estimateMin == null || !m.list.hasGrown)
  const etaRatios = ratiosFrom(etaLines, modelName, { chat: chatTitle, project: folderName(project) })
  // The points marked as a machine's, an agent's or another chat's work, and how much of the open points' minutes they are.
  const runs = Array.isArray(input.runs) ? input.runs.map(Number) : null
  // Sent again, it names the open ones: a point done keeps the mark it ran under, for the time log.
  if (runs)
    m.points.forEach((p, i) => {
      if (p.state !== 'done') p.isRun = runs.includes(i + 1)
    })
  const open = m.points.map((p, i) => ({ isRun: !!p.isRun, min: p.state !== 'done' ? Math.max(0, Number(each[i]) || (each.length ? 0 : 1)) : 0 }))
  const openMin = open.reduce((sum, p) => sum + p.min, 0)
  const runShare = openMin > 0 ? open.reduce((sum, p) => sum + (p.isRun ? p.min : 0), 0) / openMin : 0
  const fixed = correctedList(minutes, runShare, etaRatios)
  const listMin = !isRefresh && fixed !== null ? rounded(minutes, fixed) : round(minutes)
  const correctedMin = fixed !== null ? listMin : null
  m.list.eta = { min: listMin, at: now, held: m.list.heldMs, said: round(minutes) }
  // Kept as sent, and corrected by how past estimates turned out (once there are enough on record).
  if (!isLater) {
    m.list.estimateMin = round(minutes)
    m.list.correctedMin = correctedMin
  } else if (!isRefresh) m.list.plan = { estimateMin: round(minutes), correctedMin, ranMs: listTimes(m, now).actualMs }
  m.list.hasGrown = false
  each.forEach((v, i) => {
    const p = m.points[i]
    if (!p) return
    // 0 for a point still open: nothing left to go on it (its older time to go is not kept).
    if (isLater && Number(v) === 0 && p.state !== 'done') p.eta = { min: 0, at: now, held: p.heldMs ?? 0 }
    if (!(Number(v) > 0)) return
    const own = correctedPoint(Number(v), p.isRun, etaRatios)
    const corrected = own !== null ? rounded(Number(v), own) : null
    if (p.state !== 'done') p.eta = { min: isRefresh ? round(Number(v)) : (corrected ?? round(Number(v))), at: now, held: p.heldMs ?? 0 }
    // A point's first estimate is its own (one added since the list's first estimate gets it here).
    if (isLater && (p.estimateMin != null || m.list?.estimateMin == null)) return
    p.estimateMin = round(Number(v))
    p.correctedMin = corrected
  })
  // Corrected, the points' figures may add up to less than the list's (each kind has its own ratio): the list's stands,
  // and each open point counts for its share of it (listLeft). A refresh's are Claude's own, and cap it as given.
  const byPoints = m.points.reduce((sum, p) => sum + (p.state !== 'done' && p.eta?.at === now ? p.eta.min : 0), 0)
  if (!isRefresh && byPoints > 0 && byPoints < listMin) m.list.eta.scale = listMin / byPoints
  // The bar may show another figure than the estimate: a job that has measured its own time left, or the open points'.
  const { left, by } = listTimeLeft(m, now)
  const isAsGiven = typeof left !== 'number' || Math.abs(left - listMin * 60_000) < 30_000
  const why = by ? `job "${by.name}" goes by its own count` : 'the open points add up to that'
  const told = left === 'over' ? 'the bar shows "over the estimate", since the open points were given 0 min: send the minutes still to go on each.' : isAsGiven ? `tell the person ${listMin} min, the figure the bar shows.` : `the bar shows ${leftText(left)} (${why}): tell the person that figure.`
  const points = each.length ? `, ${each.length} points` : ''
  if (isRefresh) return `Noted: ${listMin} min still to go for the list${points}, shown as you gave it (its points are the ones you estimated); ${told}${named}`
  const corrected = correctedMin !== null ? `; by your past estimates the bar shows about ${listMin} min` : ''
  return `Noted: ${round(minutes)} min ${isLater ? 'still to go ' : ''}for the list${points}${corrected}: ${told}${named}`
}
