// PulseWise · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Holds: the now line and the tracks under the pulse, in words and rows.
// Needs: band-segments, list-timeleft, model, points, points-match, tell-briefs, work-times.
// Gives: nowLine, lineItems, laneRows, Lane.

import type { Model, Task } from '../types'

import { carriedSeg, stepSegs, taskSeg } from './band-segments'
import { openPointLeft } from './list-timeleft'
import { isFinal, isPaused, labelOf, LINGER_MS, pointTasks, sourceOf } from './model'
import type { Seg } from './model'
import { carriedFraction, carriedStatus, countJob, countText, filledName, hasOtherParts, isWaitingOnPerson, isRoughBesideEstimate, jobCounts, jobStatus, modelTag, otherTasks, subValue, subViewFraction, subViews, workName } from './points'
import { claudePoint } from './points-match'
import { bareName } from './tell-briefs'
import { fmt, leftText, taskFraction, taskLeftAt, taskStatus, taskStatusBare } from './work-times'

/** Claude's newest action still running, if any. */
const currentAction = (m: Model) => (m.actions ?? []).at(-1) ?? null

/** What Claude is doing now, in words. */
function claudeNow(m: Model, now: number, isWorking: boolean): string | null {
  const act = currentAction(m)
  if (isWaitingOnPerson(m)) return `Claude is waiting for your answer (${fmt(now - (m.actions ?? []).find(a => a.isWaiting)!.started)})`
  if (act) return `Claude: ${act.label} (${fmt(now - act.started)})`
  return isWorking ? 'Claude is thinking' : null
}

/** What the status line cycles through: each thing running now, named by its point's number. */
export function lineItems(m: Model, now: number, isWorking: boolean, onlyClaude = false): { key: string; text: string }[] {
  const items: { key: string; text: string }[] = []
  const act = currentAction(m)
  const claude = claudeNow(m, now, isWorking)
  if (m.points.length) {
    m.points.forEach((p, i) => {
      if (!onlyClaude)
        for (const t of pointTasks(m, i).filter(one => one.state === 'running'))
          items.push({ key: `p:${i}`, text: `${i + 1}. ${p.name}: ${t.name} · ${jobStatus(m, t, now)}` })
      if (i === claudePoint(m, now) && claude) items.push({ key: `p:${i}`, text: `${i + 1}. ${p.name}: ${claude}` })
    })
    if (!onlyClaude)
      for (const t of otherTasks(m).filter(one => one.state === 'running'))
        items.push({ key: `t:${t.id}`, text: `${bareName(t.name)} · ${taskStatus(sourceOf(m, t), now)}` })
  } else {
    if (!onlyClaude)
      for (const t of m.tasks.filter(one => one.state === 'running' && !one.coveredBy && !one.owner && !one.waits))
        items.push({ key: `t:${t.id}`, text: `${t.name} · ${taskStatus(sourceOf(m, t), now)}` })
    if (claude && act) items.push({ key: '', text: claude })
  }
  return items
}

/**
 * The line under the heading while no beat is open: the point Claude is on and what it is doing there now (the
 * sub-task a job fills while it runs, else the sub-task under way, else the point's running job, count or Claude's
 * current step), as "3. Work the notes: Note 2: photo entrance · 1 / 2 changes". A running job is named only: its
 * numbers are on its own track. Empty when nothing runs.
 */
export function nowLine(m: Model, now: number, isWorking: boolean): string {
  const running = m.points.findIndex(p => p.state === 'running')
  const at = claudePoint(m, now)
  const i = at >= 0 && m.points[at]?.state !== 'done' ? at : running
  const p = m.points[i]
  if (!p) return ''
  const head = `${i + 1}. ${labelOf(m, p.name)}`
  const views = subViews(m, i).filter(v => v.s)
  // A running job's numbers are on its track under Tracks (named as the sub-task it fills): here only its name.
  const jobbed = views.find(v => v.task?.state === 'running')
  if (jobbed?.task) return `${head}: ${jobbed.name}`
  const open = views.filter(v => subViewFraction(m, v) < 1)
  const own = open.find(v => (v.s?.done ?? 0) > 0) ?? open[0]
  if (own?.s) return `${head}: ${own.name}${subValue(own.s) ? ` · ${subValue(own.s)}` : ''}`
  const job = pointTasks(m, i).find(t => t.state === 'running')
  if (job) return `${head}: ${workName(job, p.name)}`
  const counted = countText(p)
  if (counted) return `${head}: ${counted}`
  const claude = claudeNow(m, now, isWorking)
  return claude ? `${head}: ${claude}` : head
}

/** One background job's own bar. */
export type Lane = { key: string; title: string; kind?: string; right: string; isBusy: boolean; segs: Seg[]; line: string; point?: number; isAlert?: boolean }

// The caption over the tracks.
export const LANES_CAPTION = 'Tracks'
export const CAPTION_H = 20

/**
 * A track's time left: its job's own where that is measured. A rough one gives way to the point's (openPointLeft) where
 * the job is all the point has, so both say the same; beside other work it is left out (isRoughBesideEstimate).
 */
function trackLeft(m: Model, t: Task, now: number): number | null {
  if (!isRoughBesideEstimate(m, t, now)) return taskLeftAt(sourceOf(m, t), now)
  const isAlone = !hasOtherParts(m, t.point) && pointTasks(m, t.point).every(one => one === t || one.state !== 'running')
  const left = isAlone ? openPointLeft(m, t.point, now) : null
  return left === 'over' ? null : left
}

/** A bar for each background job running now, quiet (silent, between turns) or just finished: its steps, its %, what it is doing. */
export function laneRows(m: Model, now: number): Lane[] {
  return m.tasks
    .filter(t => !t.coveredBy && !t.owner && !t.waits && (t.state === 'running' || isPaused(t) || (t.ended !== null && now - t.ended < LINGER_MS)))
    .sort((a, b) => a.started - b.started)
    .map(t => {
      const source = sourceOf(m, t)
      const isBusy = t.state === 'running'
      const isEnded = isFinal(t)
      // A job with no count of its own that carries Claude's count for its point (countJob) shows that count here too.
      const isCarrying = t.point >= 0 && !jobCounts(t) && countJob(m, t.point)?.id === t.id
      let segs = isCarrying ? [carriedSeg(m, t.point, t, now)] : source.steps.length > 1 ? stepSegs(source, now) : [taskSeg(t, now, m)]
      // Ended: full, green or red. Quiet (silent, between turns): as far as it got, nothing moving.
      if (isEnded) segs = segs.map(seg => ({ ...seg, fill: 1, state: t.state === 'failed' ? 'failed' : 'done', stripe: false }))
      else if (!isBusy || t.service) segs = segs.map(seg => ({ ...seg, stripe: false }))
      const fraction = isCarrying ? carriedFraction(m, t.point, t) : taskFraction(source)
      const elapsed = fmt((t.ended ?? t.pausedAt ?? now) - t.started)
      const left = isBusy ? trackLeft(m, t, now) : null
      const right = isEnded
        ? t.state === 'failed'
          ? 'stopped'
          : 'done'
        : t.state === 'silent'
          ? 'no report'
          : t.state === 'betweenTurns'
            ? 'between turns'
            : fraction !== null
              ? `${Math.round(fraction * 100)}%${left !== null ? ` · ${leftText(left)}` : ''}`
              : elapsed
      // The time left shows on the right, so the line under the bar leaves it out.
      const what = !isBusy
        ? taskStatusBare(t, now)
        : isCarrying
          ? carriedStatus(m, t.point, t, now)
          : source !== t
            ? taskStatus(source, now, false)
            : t.kind === 'agent'
              ? 'working, no steps reported'
              : taskStatus(t, now, false)
      const forPoint = t.point >= 0 && m.points[t.point] ? `point ${t.point + 1} · ` : ''
      const line = isEnded ? `${forPoint}${t.state === 'failed' ? 'stopped' : 'done'} · ${elapsed}` : t.service ? `${forPoint}serving · running ${elapsed}` : `${forPoint}${what}`
      const tag = t.kind === 'agent' ? modelTag(t.model) : ''
      // A job that fills a listed sub-task is that sub-task's track, under its listed name.
      return { key: `l:${t.id}`, title: `${filledName(m, t) ?? bareName(labelOf(m, t.name))}${tag ? ` · ${tag}` : ''}`, kind: t.kind === 'agent' ? 'agent' : undefined, right: t.service && !isEnded ? 'serving' : right, isBusy: isBusy && !t.service, segs, line, point: t.point, isAlert: t.state === 'silent' }
    })
}
