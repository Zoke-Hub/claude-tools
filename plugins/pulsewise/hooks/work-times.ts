// PulseWise · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Holds: a job's own progress in figures: how full it is, how its steps share it, its time left and its status words.
// Needs: model.
// Gives: taskFraction, taskWeight, taskLeft, taskLeftAt, leastLeft, stepMs, stepShares, taskStatus, fmt, leftText.

import type { Task, TaskStep } from '../types'

import { mean } from './model'

export function fmt(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ${String(s % 60).padStart(2, '0')}s`
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`
}

export function stepFraction(s: TaskStep): number {
  if (s.state === 'done') return 1
  if (s.total && s.done !== null) return Math.min(1, s.done / s.total)
  return 0
}

/** How far a task is, 0..1, or null when it cannot count (an agent, a plain command). */
export function taskFraction(t: Task): number | null {
  if (t.state === 'done') return 1
  if (t.steps.length === 0) return null
  const counted = t.steps.some(s => s.total) || t.steps.length > 1
  if (!counted) return null
  const { shares } = stepShares(t)
  const total = shares.reduce((a, b) => a + b, 0) || 1
  return t.steps.reduce((sum, s, i) => sum + stepFraction(s) * (shares[i] ?? 0), 0) / total
}

/** A step's items as a count of things (not a % or a time share), or null. */
const stepItems = (s: TaskStep) => (s.total && s.total > 0 && s.unit !== '%' ? s.total : null)

/**
 * Each step's share of its job, in one measure: past runs' times (est_ms), else the weight given at its start, else,
 * where every step has its items from the start and none has a time or weight, its items. A step with none takes the
 * others' average; with nothing known at all, every step is an equal share (`isEven`). A job file from an older helper
 * may carry no weight at all: the same as none.
 */
export function stepShares(t: Task): { shares: number[]; isEven: boolean } {
  const known = t.steps.map(s => s.estMs ?? (s.weight != null ? s.weight * 10_000 : null))
  const isByItems = known.every(w => w === null) && t.steps.every(s => stepItems(s) !== null)
  const sized = isByItems ? t.steps.map(stepItems) : known
  const given = sized.filter((w): w is number => w !== null)
  const average = given.length ? mean(given) : 1
  return { shares: sized.map(w => w ?? average), isEven: !given.length }
}

/** A task's expected length in ms: real when done, extrapolated from its count when running. */
export function taskWeight(t: Task, now: number): number {
  const elapsed = Math.max(1000, (t.ended ?? t.pausedAt ?? now) - t.started)
  if (t.state !== 'running') return elapsed
  const f = taskFraction(t)
  if (f !== null && f > 0.03) return Math.max(elapsed, elapsed / f)
  return elapsed * 1.3 + 5000
}

/** A step's own time so far: its stretches added up, never the gap between them. */
export const stepMs = (s: TaskStep, now: number) => (s.spentMs ?? 0) + (s.started !== null ? Math.max(0, (s.ended ?? now) - s.started) : 0)

// No time left is told before this much of the count, or this long in.
const MIN_FRACTION = 0.03
const MIN_ELAPSED_MS = 8000

/**
 * About how long a running task has left, in ms, and whether that is measured. Null until it can tell: no count yet,
 * under 3 % done, or under 8 s in.
 *
 * Solid: the steps still to do added up (measuredLeft), each by its own pace, or by its size from the start (a past run's
 * time, a weight). One kind of work never times another: 3 drawings in 5 minutes say nothing of 45 stills, nor of 3
 * other drawings, and a step with no size says nothing of the sized ones.
 * Rough: the rest, steps taken as equal shares or timed by items counted across them (unevenLeft). It shows on the job
 * alone and never stands in for Claude's estimate (listLeft). Where the steps count different things, not even that.
 */
export function taskLeft(t: Task, now: number): { ms: number; isSolid: boolean } | null {
  if (t.state !== 'running') return null
  const f = taskFraction(t)
  const elapsed = now - t.started
  const canTell = f !== null && f >= MIN_FRACTION && f < 1 && elapsed >= MIN_ELAPSED_MS
  const measured = measuredLeft(t, now, canTell)
  if (measured !== null) return { ms: measured, isSolid: true }
  if (!canTell || new Set(t.steps.filter(s => s.total).map(s => s.unit ?? '')).size > 1) return null
  const uneven = unevenLeft(t, now)
  if (uneven === null) return null
  return { ms: Math.max(uneven ?? (elapsed * (1 - f)) / f, leastLeft(t, now)), isSolid: false }
}

/**
 * The least a running task can still take: what its running step has left at that step's own pace (paceOf), whatever
 * comes after it; 0 where that can't be told. No rough time or estimate may say less.
 */
export function leastLeft(t: Task, now: number): number {
  if (t.state !== 'running') return 0
  return Math.max(0, ...t.steps.filter(s => s.state === 'running').map(s => stepLeft(s, paceOf(s, t, now)) ?? 0))
}

/** What a counted step has left at its pace; null with none to go by. */
const stepLeft = (s: TaskStep, pace: ReturnType<typeof paceOf>) => (pace && s.total ? (pace.ms * ((s.total - (s.done ?? 0)) / s.total)) / pace.share : null)

/** A running task's time left as its own row shows it, measured or rough (taskLeft). */
export const taskLeftAt = (t: Task, now: number) => taskLeft(t, now)?.ms ?? null

/**
 * The running step's share done in its present stretch and the time that took, where it is enough to go by. Items done
 * before the stretch, and time spent in an earlier one, are none of its pace: a step first heard of at 30 of 45 has done
 * nothing yet, and one run again counts from its start.
 */
function paceOf(s: TaskStep, t: Task, now: number): { share: number; ms: number } | null {
  if (s.started === null || !s.total || s.done === null || s.done >= s.total) return null
  const share = (s.done - (s.fromDone ?? 0)) / s.total
  // Never more than its job's (a file from an older helper may have a step begin too early).
  const ms = Math.min(now - s.started, now - t.started)
  return share < MIN_FRACTION || ms < MIN_ELAPSED_MS ? null : { share, ms }
}

/**
 * The steps still to do, added up: the running one at its own pace (paceOf), else what is left of its size where the job
 * can tell at all (`canTell`), and the ones after it by their sizes. A size is a past run's time, or a weight at the pace
 * the weighted steps kept so far. Null where one has neither, or the running one has outrun its size with no count.
 */
function measuredLeft(t: Task, now: number, canTell: boolean): number | null {
  const running = t.steps.find(s => s.state === 'running')
  if (!running) return null
  const pace = paceOf(running, t, now)
  let [weights, spent] = [0, 0]
  for (const s of t.steps) {
    if (s.weight == null || (s.state !== 'done' && !(s === running && pace))) continue
    weights += s === running && pace ? s.weight * pace.share : s.weight
    spent += s === running && pace ? pace.ms : stepMs(s, now)
  }
  const sizeOf = (s: TaskStep) => s.estMs ?? (s.weight != null && weights > 0 ? (s.weight * spent) / weights : null)
  const size = canTell ? sizeOf(running) : null
  let left = stepLeft(running, pace) ?? (size === null ? null : size - stepMs(running, now))
  if (left === null || left <= 0) return null
  for (const s of t.steps) {
    if (s.state !== 'pending') continue
    const ms = sizeOf(s)
    if (ms === null) return null
    left += ms
  }
  return left
}

// Finished steps this many times apart in length ran unevenly: their average says nothing of the steps still to come.
const UNEVEN_RATIO = 3

/**
 * The time left of a job whose steps nothing sizes (stepShares: no weight, past time or items from the start) and
 * whose finished steps took very different times (UNEVEN_RATIO): not the average step times the steps left (one slow
 * step would make every step ahead as slow), but the time per item of its counted steps times the items still to do,
 * when every step ahead has its count; else null (a count of steps says nothing of time, so only the % shows).
 * Where they ran evenly, or only one has finished, null once the running step overruns them (overrun); undefined
 * where something sizes the steps or nothing is off.
 */
function unevenLeft(t: Task, now: number): number | null | undefined {
  if (!stepShares(t).isEven) return undefined
  const finished = t.steps.filter(s => s.state === 'done' && s.started !== null && s.ended !== null)
  const lengths = finished.map(s => Math.max(1, stepMs(s, now)))
  if (lengths.length < 2 || Math.max(...lengths) < UNEVEN_RATIO * Math.min(...lengths)) return overrun(t, lengths, now)
  const ahead = t.steps.filter(s => s.state !== 'done')
  const running = ahead.find(s => s.state === 'running' && s.started !== null && (s.done ?? 0) > 0 && stepItems(s) !== null)
  let [items, spent] = [0, 0]
  finished.forEach((s, i) => {
    if (stepItems(s) === null) return
    items += stepItems(s) as number
    spent += lengths[i] as number
  })
  if (running) {
    items += running.done as number
    spent += stepMs(running, now)
  }
  const toDo = ahead.map(s => (stepItems(s) === null ? null : (stepItems(s) as number) - (s.state === 'running' ? s.done ?? 0 : 0)))
  if (!items || toDo.some(n => n === null)) return null
  return (spent / items) * toDo.reduce((a: number, b) => a + (b ?? 0), 0)
}

/**
 * Null (only the % shows) when the running step has already run UNEVEN_RATIO times the finished steps' average: the
 * finished ones say nothing of the steps ahead (one 43 s step then a 7-minute one would read 40 minutes left with six
 * steps). Undefined otherwise, or with no step finished, so the plain time left stands.
 */
function overrun(t: Task, lengths: number[], now: number): null | undefined {
  const running = t.steps.find(s => s.state === 'running' && s.started !== null)
  if (!running || !lengths.length) return undefined
  return stepMs(running, now) > UNEVEN_RATIO * mean(lengths) ? null : undefined
}

/**
 * A time left as a few words, one wording everywhere (the pulse, a job's row, an opened beat): "under 1 min left",
 * whole minutes rounded up ("6 min left"), then hours ("1 h 05 min left").
 */
export function leftText(ms: number): string {
  const s = Math.max(0, ms / 1000)
  if (s < 60) return 'under 1 min left'
  const m = Math.ceil(s / 60)
  return m < 60 ? `${m} min left` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min left`
}

/** A point's whole estimate before it starts, in the same words as leftText: "estimate under 1 min", "estimate 6 min". */
export const estimateText = (ms: number) => `estimate ${leftText(ms).replace(/ left$/, '')}`

/** A running task's status, with its time left when it can tell (left out where the time left shows beside it). */
export function taskStatus(t: Task, now: number, withLeft = true): string {
  const status = taskStatusBare(t, now)
  const left = withLeft ? taskLeftAt(t, now) : null
  return left !== null ? `${status} · ${leftText(left)}` : status
}

export function taskStatusBare(t: Task, now: number): string {
  if (t.state === 'failed') return `stopped${t.message ? ` · ${t.message}` : ''}`
  if (t.state === 'done') return `done · ${fmt((t.ended ?? now) - t.started)}${t.redoOf ? ` (redo of “${t.redoOf}”)` : ''}`
  if (t.state === 'silent') return `no report for ${fmt(now - t.updated)} · it runs again when it reports`
  if (t.state === 'betweenTurns') return `between turns · ${fmt(now - (t.pausedAt ?? now))}`
  if (t.redoOf) return `redo of “${t.redoOf}” · ${taskStatusBare({ ...t, redoOf: null }, now)}`
  const current = t.steps.find(s => s.state === 'running')
  const prefix = current && t.steps.length > 1 ? `${current.name} · ` : ''
  if (current && current.total) {
    // The % is the whole job's (steps done and the current one's share), never the current step's alone: a job half
    // through reads 50 %, its current step's own count beside it.
    const stepPct = Math.round(stepFraction(current) * 100)
    const pct = Math.round((taskFraction(t) ?? stepFraction(current)) * 100)
    const isPercent = current.unit === '%'
    if (isPercent) return t.steps.length > 1 ? `${current.name} ${stepPct}% · ${pct}%` : `${pct}%`
    return `${prefix}${current.done ?? 0} / ${current.total}${current.unit ? ` ${current.unit}` : ''} · ${pct}%`
  }
  const since = fmt(now - (current?.started ?? t.started))
  if (t.kind === 'agent') return `working ${since}${t.actions ? ` · ${t.actions} actions` : ''}`
  if (t.kind === 'shell' && !t.steps.length) return `running ${since} · this command gives no count`
  return `${prefix}working ${since}`
}
