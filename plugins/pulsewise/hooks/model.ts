// PulseWise · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Holds: the bar's model: its empty state, the types used everywhere, the timings and name limits, a task's life, small helpers.
// Needs: nothing of PulseWise's own.
// Gives: EMPTY, the types Api, Seg, Effect, JobFile, isFinal / isPaused / isAnyWorkRunning, tell / takeNotes, copy, clip, labelOf.

import type { ElementTable, Hook } from 'claude-code'

import type { Model, Task } from '../types'

export type Api = Parameters<Hook<'session.start'>>[0]
/** A tool PulseWise declares for Claude (its count, its estimate). */
export type ToolSpec = Parameters<Api['tool']['register']>[0]
/** The app's word on each background agent, as `$.agent.list()` gives it. */
export type AgentInfo = Awaited<ReturnType<Api['agent']['list']>>[number]
// The desktop's elements, as $.ui.resolve hands them out.
export type Ui = ElementTable<'desktop'>

/** A job file the progress helper writes (~/.claude/progress/progress.py). */
export type JobFile = {
  id: string
  name: string
  point: string | null
  session: string | null
  host_session: string | null
  pid: number | null
  heartbeat: boolean
  ttl_ms?: number | null
  redoes?: string | null
  script: string
  argv: string
  started: number
  updated: number
  ended: number | null
  state: 'running' | 'done' | 'failed'
  message: string | null
  /** A `run` whose command has printed for a while with no count in it (the helper's NO_COUNT_S). */
  uncounted?: boolean
  steps: {
    name: string
    state: string
    done: number | null
    total: number | null
    unit?: string | null
    /** Missing in a file from an older helper. */
    weight?: number | null
    est_ms?: number | null
    /** Its time in earlier stretches, when it was finished and then started again. */
    spent_ms?: number
    /** Its count when its running stretch began. */
    from_done?: number | null
    started: number | null
    ended: number | null
  }[]
}

/** One segment of a bar: a task-list point, a task, or a step of a job. */
export type Seg = {
  key: string
  name: string
  weight: number
  fill: number
  state: 'pending' | 'running' | 'done' | 'failed'
  stripe: boolean
  status: string
  /** "3 at once" on a point running several tasks. */
  badge?: string
}

export const EMPTY: Model = { points: [], tasks: [], actions: [], log: [], side: [], finishedAt: null, phase: 'idle', phaseAt: null, turn: 0, listTurn: -1, closedJobs: {} }

/** Done or failed: ended, once. Only an agent that acts again comes back from it. */
export const isFinal = (t: Task) => t.state === 'done' || t.state === 'failed'

/** Silent or between turns: not heard from, not ended. It counts again the moment it reports or acts. */
export const isPaused = (t: Task) => t.state === 'silent' || t.state === 'betweenTurns'
/** The average of some lengths or sizes; callers say what an empty list means. */
export const mean = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0) / xs.length

/** Running work goes quiet: a job silent, an agent between turns. Its time stands still from now. */
export function pause(t: Task, now: number) {
  if (t.state !== 'running') return
  t.state = t.kind === 'agent' ? 'betweenTurns' : 'silent'
  t.pausedAt = now
}

/** Quiet work reports or acts again: it runs. */
export function resume(t: Task) {
  if (!isPaused(t)) return
  t.state = 'running'
  t.pausedAt = null
}

/**
 * Whether a task holds the bar open: running, not covered by the helper job that reports it (the job counts instead),
 * and not a command of an agent that is no longer running (its ends go to that agent, never to this chat).
 */
function isWorkRunning(m: Model, t: Task): boolean {
  if (t.state !== 'running' || t.coveredBy || t.service) return false
  if (!t.owner || t.pid !== null) return true
  return m.tasks.some(agent => agent.id === t.owner && agent.state === 'running')
}

export const isAnyWorkRunning = (m: Model) => m.tasks.some(t => isWorkRunning(m, t))

// A heartbeat older than this means the script is gone (its pid is then checked).
export const STALE_MS = 30_000
// A finished bar stays up this long, then hides.
export const LINGER_MS = 10_000
// The band redraws this often while something runs (the 'working' block moves by itself in between).
export const TICK_MS = 3_000

export const TOAST_AFTER_MS = 30_000

// The longest name the bar and its hover boxes show whole: a point's, a job's, a command's or an agent's. A longer one
// gets a short label from a small model (shortenLong), shown on the bar in its place.
export const NAME_LIMIT = 32
// Claude runs a little over a length it is given, so names are asked for at about 70% of the limit.
export const NAME_ASK = 22
// The longest heading (the request a list is for) kept: it shows on one line over the pulse.
export const HEADING_LIMIT = 60

export const base = (path: string) => path.split(/[\\/]/).filter(Boolean).pop() ?? path

export const clip = (text: string, room: number) =>
  text.length <= room ? text : `${text.slice(0, Math.max(1, room - 1))}…`

export const esc = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export const copy = (m: Model): Model => JSON.parse(JSON.stringify(m)) as Model

/** The name the bar shows: the short label the small model wrote for a long name (shortenLong), else the name. */
export const labelOf = (m: Model, name: string) => m.labels?.[name] ?? name

export function blockText(content: unknown): string {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  return content
    .map(block => {
      const b = block as { type?: string; text?: unknown; content?: unknown }
      if (typeof b.text === 'string') return b.text
      if (b.type === 'tool_result') return blockText(b.content)
      return ''
    })
    .join('\n')
}

/**
 * A point's own work: its tasks, less those another stands for (an agent's jobs and commands on the agent's own point
 * show through the agent). An agent's job on another point, one of several points it was handed, shows on that one.
 */
export const pointTasks = (m: Model, index: number) =>
  m.tasks.filter(t => t.point === index && !t.coveredBy && !t.service && (!t.owner || m.tasks.find(o => o.id === t.owner)?.point !== index))

/** The task whose progress stands for this one: an agent's newest job that counts or has steps (one on the agent's own point first), else itself. */
export function sourceOf(m: Model, t: Task): Task {
  if (t.kind !== 'agent') return t
  const jobs = m.tasks.filter(o => o.owner === t.id && o.kind === 'job' && (o.steps.length > 1 || o.steps.some(s => s.total))).sort((a, b) => b.started - a.started)
  return jobs.find(o => o.point === t.point) ?? jobs[0] ?? t
}

/** This chat's typical point length: finished points that really ran (a point ticked in passing is no measure). */
export function averageDone(m: Model): number {
  const lengths = m.points
    .filter(p => p.state === 'done' && p.started !== null && p.ended !== null)
    .map(p => (p.ended as number) - (p.started as number))
    .filter(length => length >= 2000)
  return lengths.length ? Math.max(5000, mean(lengths)) : 60_000
}

/**
 * Claude's own part stands still: its turn ended with points open (it waits for the person, or for its background
 * work to wake it) or the person pressed Stop. Until its next turn, its readout and its beats' sizes do not move.
 */
export const isHeld = (m: Model) => m.phase === 'awaitingReply' || m.phase === 'stoppedByPerson'

/** The time Claude's own part of a point has reached: now, or the moment its turn ended or was stopped. */
export const ownNow = (m: Model, now: number) => (isHeld(m) ? Math.min(now, m.phaseAt ?? now) : now)

/**
 * What a change asks the world for once it is written: a toast, the taskbar flash, a job's end written back to its
 * file. A change can be worked out more than once (a write that another beat is worked out again on the newer model),
 * so these are collected while it is worked out and run once, after the write that counts.
 */
export type Effect =
  | { kind: 'toast'; text: string }
  | { kind: 'attention' }
  | { kind: 'closeFile'; id: string; ok: boolean; ended: number; message: string | null; seen: number }
  | { kind: 'logList'; record: EtaRecord }

/**
 * One line of the time log (~/.claude/progress/eta-log.jsonl): a task list's estimates beside its real times, waits
 * for the person left out. Lines from another computer (its `machine`) can be appended to the same file.
 */
export type EtaRecord = {
  v: 1
  at: string
  machine: string
  model: string
  chat: string
  project: string
  /** The request the list was for (missing on lines from before 2026-12-23). */
  heading?: string | null
  complete: boolean
  /** Claude's first estimate as sent, and PulseWise's correction of it by the past ratios (null before there are any). */
  estimate_min: number | null
  corrected_min?: number | null
  /** The last estimate sent after the list's points changed: minutes still to go, and how long it had run by then. */
  plan?: { estimate_min: number; corrected_min: number | null; ran_min: number } | null
  actual_min: number
  waited_min: number
  points: {
    name: string
    done: boolean
    estimate_min: number | null
    corrected_min?: number | null
    actual_min: number | null
    count: { done: number; total: number; unit: string | null } | null
    jobs: number
    /** Claude said its time is mostly a machine's, an agent's or another chat's (missing where it marked no point). */
    runs?: boolean
  }[]
}

// The most notes kept waiting for Claude's next call: older ones go first.
const NOTES_KEPT = 6

/** A note for Claude, read with the answer to its next call (takeNotes). */
export function tell(m: Model, note: string) {
  if ((m.notes ?? []).includes(note)) return
  m.notes = [...(m.notes ?? []), note].slice(-NOTES_KEPT)
}

/** The notes waiting for Claude, as one block, taken off the model; null when there are none. */
export function takeNotes(m: Model): string | null {
  const notes = m.notes ?? []
  if (!notes.length) return null
  m.notes = []
  return notes.map(note => `PulseWise: ${note}`).join('\n')
}
