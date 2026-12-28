// PulseWise · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Holds: the time left the bar shows for the list and for an opened point, and its hover note.
// Needs: model, points, work-times.
// Gives: listLeft, listTimeLeft, listRight, openPointLeft, etaNote.

import type { Model, Point } from '../types'

import { mean } from './model'
import { hasOtherParts, isListWaiting, mainLeft, mainRight, otherTasks, ownFraction, pointLeast, pointLeft, workLeft } from './points'
import type { WorkLeft } from './points'
import { leftText } from './work-times'

/** Minutes in ms. */
const minMs = (minutes: number) => minutes * 60_000

/**
 * The moment worked time counts up to: now, or when Claude's turn began waiting on the person (worked time stands still
 * then; the wait is added to the held times later).
 */
const workedTo = (m: Model, now: number) => (m.waitFrom != null ? Math.min(now, m.waitFrom) : now)

/** The time a point has worked since `since` (as of `at`, waits for the person left out); 0 for one not begun. */
function workedOn(p: Point, since: number, held: number, at: number): number {
  const begun = p.started ?? p.seenAt ?? null
  return begun === null ? 0 : Math.max(0, at - Math.max(since, begun) - Math.max(0, (p.heldMs ?? 0) - held))
}

// How a list's own pace is read, chosen by replaying the time log (the newest two fifths of its lists kept back for the check). The pace is
// the time its points took over the time they were given, held to 1 by the weight of the list's whole figure (PACE_HOLD
// times); and a point under way has at least LEAST_LEFT of its length to go, however long it has run: work that has gone
// on for long goes on for a good while more.
const PACE_HOLD = 1
const LEAST_LEFT = 0.4

/**
 * What is left of a point given `given` ms that has worked `worked`, at a list's pace; less the more of it is counted.
 * 0 only for one given nothing: one counted to its end but still open has next to nothing left ("under 1 min").
 */
function leftOf(m: Model, index: number, given: number, worked: number, pace: number): number {
  if (given <= 0) return 0
  const whole = given * pace
  if (worked <= 0) return whole
  return Math.max(1, whole - worked, LEAST_LEFT * Math.max(whole, worked) * (1 - Math.min(1, ownFraction(m, index) ?? 0)))
}

type ListPace = { pace: number; lefts: (number | null)[] }

/**
 * A list's pace since Claude last gave its time still to go (`list.eta`), and what each open point has left at that pace.
 * Each point holds its share of the list's figure by its own minutes given then, the points done since included; one with
 * none counts as the average of the others given any. Points that add up to less than the list's figure hold it down to their sum, unless
 * the correction made them so (`scale`). Points side by side add up to more: each holds its share of the clock time.
 */
function listPace(m: Model, now: number): ListPace | null {
  const eta = m.list?.eta
  if (!eta || !m.list) return null
  const at = workedTo(m, now)
  const inIt = m.points.map(p => p.state !== 'done' || (p.eta?.at === eta.at && (p.ended ?? 0) >= eta.at))
  const given = m.points.map((p, i) => (inIt[i] && p.eta && p.eta.at === eta.at ? p.eta.min : null))
  const some = given.filter((min): min is number => min !== null && min > 0)
  const average = some.length ? mean(some) : 1
  const minutes = given.map((min, i) => (inIt[i] ? (min ?? average) : 0))
  const sum = minutes.reduce((all, min) => all + min, 0)
  const isAllGiven = given.every((min, i) => min !== null || !inIt[i])
  const whole = minMs(isAllGiven ? Math.min(eta.min, sum * (eta.scale ?? 1)) : eta.min)
  const share = sum > 0 ? whole / minMs(sum) : 0
  const shares = minutes.map(min => minMs(min) * share)
  const hold = PACE_HOLD * whole
  if (hold <= 0) return { pace: 1, lefts: m.points.map(p => (p.state === 'done' ? null : 0)) }
  // The time each open point has worked since, on the clock and (side by side) in the same measure as its share.
  const worked = m.points.map((p, i) => (inIt[i] && p.state !== 'done' ? workedOn(p, eta.at, p.eta?.at === eta.at ? p.eta.held : 0, at) : 0))
  const counted = worked.map(ms => ms * Math.min(1, share))
  const elapsed = Math.max(0, at - eta.at - Math.max(0, m.list.heldMs - eta.held))
  // The points done took the time gone, less what the ones under way have worked.
  let took = Math.max(0, elapsed - Math.max(0, ...worked)) + hold
  let held = m.points.reduce((all, p, i) => all + (p.state === 'done' ? (shares[i] ?? 0) : 0), 0) + hold
  // One past its time already says so too. The furthest past joins first, each only while it is slower than the pace so
  // far: one joins at the very pace it has then, so the time left never jumps as it does.
  const past = shares.map((share, i) => ({ share, ms: counted[i] ?? 0 })).filter(one => one.share > 0 && one.ms > 0)
  for (const one of past.sort((a, b) => b.ms / b.share - a.ms / a.share)) {
    if (one.ms / one.share <= took / held) break
    took += one.ms
    held += one.share
  }
  const pace = took / held
  return { pace, lefts: m.points.map((p, i) => (p.state === 'done' ? null : leftOf(m, i, shares[i] ?? 0, counted[i] ?? 0, pace))) }
}

/**
 * The whole list's time left, from the time still to go Claude last gave (its corrected estimate, or a refresh since:
 * `list.eta`): what its open points still hold of it, at the pace the list has really gone since (listPace), so a list
 * that runs slower than its estimate says so and never reads as used up with work still to do. Running work's measured time
 * left (never a rough one: taskLeft) stands in for a point's where it can tell, and the total is never less than any of it;
 * where all the work still to do can tell (mainLeft), that is the time left. 'over' only when Claude gave the open points
 * nothing. Without an estimate, mainLeft as before.
 * `by`: the job most of the figure is measured on; null where it comes from the estimate.
 */
export function listTimeLeft(m: Model, now: number): { left: number | 'over' | null; by: WorkLeft['task'] | null } {
  const work = mainLeft(m, now)
  const paced = work === null && !m.points.every(p => p.state === 'done') ? listPace(m, now) : null
  if (!paced) return { left: work?.ms ?? null, by: work?.task ?? null }
  let known: WorkLeft | null = null
  const know = (one: WorkLeft | null) => {
    if (one !== null && one.ms > (known?.ms ?? 0)) known = one
  }
  let left = 0
  m.points.forEach((p, i) => {
    if (p.state === 'done') return
    const real = pointLeft(m, i, now, true)
    know(real)
    // Never less than the step running now has left at its own pace, though the steps after it can't be told.
    const least = pointLeast(m, i, now)
    know(least)
    left += real !== null && !hasOtherParts(m, i) ? real.ms : Math.max(real?.ms ?? 0, least?.ms ?? 0, paced.lefts[i] ?? 0)
  })
  for (const t of otherTasks(m).filter(one => one.state === 'running')) know(workLeft(m, t, now, true))
  // Read back through a cast: the compiler does not follow what `know` sets.
  const measured = known as WorkLeft | null
  if (measured !== null && measured.ms * 2 > left) return { left: Math.max(left, measured.ms), by: measured.task }
  return { left: left > 0 ? left : 'over', by: null }
}

/** The whole list's time left (listTimeLeft), without what it comes from. */
export const listLeft = (m: Model, now: number) => listTimeLeft(m, now).left

/**
 * The whole list's % (in the row over the pulse, or beside it) with its time left (listLeft): "40% · 6 min left", or "over the estimate"
 * when Claude gave the open points nothing. A list with no estimate keeps its running work's time left alone, when that can tell (mainRight).
 * While the list waits on the person (isListWaiting) it says so, with no time left.
 */
export function listRight(m: Model, pct: number, now: number): string {
  if (isListWaiting(m) && pct < 100) return `waiting · ${pct}%`
  const left = listLeft(m, now)
  // With no estimate, listLeft is mainLeft's time (never 'over').
  if (!m.list?.eta) return mainRight(pct, left === 'over' ? null : left)
  if (left === null || pct >= 100) return `${pct}%`
  return `${pct}% · ${left === 'over' ? 'over the estimate' : leftText(left)}`
}

/** Minutes as said in a hover note: whole ones, or one decimal under 10 ("2.1 min", "14 min"). */
const minWords = (min: number) => `${min < 10 ? Math.round(min * 10) / 10 : Math.round(min)} min`

/**
 * Where the list's time left comes from, for its hover note: the running work's own counts, or Claude's estimate and,
 * where its past estimates corrected it, by how much (so a time left far from what Claude said in the chat explains
 * itself). Empty when no time left shows. Short (50 characters at most), so the note shows whole at the row's
 * right end, where it is pulled in from the band's edge: a long one ran off the window's left.
 */
export function etaNote(m: Model, now: number): string {
  const isByWork = listTimeLeft(m, now).by !== null
  const eta = m.list?.eta
  if (!m.list || !eta) return isByWork ? 'From the running work’s own counts' : ''
  if (isByWork) return 'From the running work’s counts, not the estimate'
  // The estimate the time left counts from: the latest Claude gave (a refresh's too), as sent and as corrected. A list
  // saved before eta kept `said` falls back to its first estimate.
  const said = eta.said ?? m.list.estimateMin
  const fixed = eta.said != null ? eta.min : m.list.correctedMin
  if (said == null) return 'From Claude’s estimate'
  // A list going clearly slower or faster than given: that is what the figure now goes by.
  const pace = listPace(m, now)?.pace ?? 1
  if (pace > 1.25 || pace < 0.8) return `Claude said ${minWords(said)}; it is going ${pace > 1 ? 'slower' : 'faster'}`
  if (fixed == null || Math.abs(fixed - said) < 0.5) return `From Claude’s estimate: ${minWords(said)}`
  return `Claude said ${minWords(said)}; estimates run ${fixed < said ? 'long' : 'short'}: ${minWords(fixed)}`
}

/**
 * An opened point's time left: its running work's own, where that can tell (pointLeft; only a measured one where Claude
 * estimated the point); else what is left of the estimate Claude gave it, at the list's own pace (listPace), and 'over'
 * only for one given nothing. Null where neither can tell.
 */
export function openPointLeft(m: Model, index: number, now: number): number | 'over' | null {
  const p = m.points[index]
  const real = pointLeft(m, index, now, !!p?.eta)
  if (real !== null && !(p?.eta && hasOtherParts(m, index))) return real.ms
  if (!p || p.state === 'done' || isListWaiting(m)) return null
  // Never less than a job doing one part of it has left, nor than a job's running step has.
  const pace = p.eta && p.eta.at === m.list?.eta?.at ? (listPace(m, now)?.pace ?? 1) : 1
  const own = p.eta ? leftOf(m, index, minMs(p.eta.min), workedOn(p, p.eta.at, p.eta.held, workedTo(m, now)), pace) : null
  const left = own === null ? null : Math.max(own, real?.ms ?? 0, pointLeast(m, index, now)?.ms ?? 0)
  return left === null ? null : left > 0 ? left : 'over'
}
