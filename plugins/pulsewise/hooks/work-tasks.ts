// PulseWise · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Holds: background work coming and going: added, ended, held, opened again, let go; what is only a server or a wait.
// Needs: model, points-match, secrets, work-times.
// Gives: addTask, endTask, reviveAgent, reopenJob, dropTasks, addHeld, isWaitOnly, isServiceWork.

import type { Model, Task } from '../types'

import { isFinal, isPaused, pause, resume, TOAST_AFTER_MS } from './model'
import type { Effect } from './model'
import { matchingPoint, tellEarlyWork } from './points-match'
import { scrubSecrets } from './secrets'
import { fmt } from './work-times'

/** Time spent waiting on the person (Claude's turn over, or a question open): it counts against no point or list. */
export function addHeld(m: Model, ms: number) {
  if (!(ms > 0)) return
  for (const p of m.points) if (p.state === 'running' || (p.state === 'pending' && p.seenAt != null)) p.heldMs = (p.heldMs ?? 0) + ms
  if (m.list && !m.list.logged) m.list.heldMs += ms
}

// A background command that serves or watches (a preview server, a watcher): it keeps running and is not progress.
export const SERVICE_WORDS = /\b(serve|serves|serving|server|watch|watches|watcher|watching|http\.server|live-server|vite|nodemon|tail -f)\b/i
export const isServiceWork = (t: Pick<Task, 'kind' | 'name' | 'command'>) =>
  (t.kind === 'shell' || t.kind === 'task') && SERVICE_WORDS.test(`${t.name} ${t.command ?? ''}`)

/*
 * A background command that only waits: Claude's own wake-up timer (`sleep 600; echo "check the run"`), or a loop that
 * polls until something is there (`until [ -f out.json ]; do sleep 5; done`, `while kill -0 $pid; do sleep 10; done`).
 * It is Claude's check on its own work, not work: it stays off the bar by itself (waits), the work it waits on shows.
 * Every statement of it is a sleep, a line printed, a test, a loop's own words or a loop's condition (until, while,
 * if: anything that checks), and one of them sleeps.
 */
const WAIT_SLEEP = /\bsleep\s+[\d.]+[smhd]?\b|\bstart-sleep\b|\btimeout\s+\/t\s+\d+/i
const WAIT_STEP =
  /^(sleep\s+[\d.]+[smhd]?|start-sleep\b.*|timeout\s+\/t\s+\d+(\s+\/nobreak)?|echo\b.*|printf\b.*|write-(output|host)\b.*|''|true|false|:|break|continue|exit(\s+\d+)?|done|fi|esac|\[\[?\s.*|test\s.*|kill\s+-0\b.*|pgrep\b.*|test-path\b.*|grep\s+-q.*)$/i
const LOOP_HEAD = /^(until|while|if|elif|for)\s/i

export function isWaitOnly(command: string): boolean {
  // Quoted words can hold anything (";" in an echo): they stand as one plain word.
  const text = command.replace(/'[^']*'|"[^"]*"/g, "''").replace(/(^|\s)#[^\n]*/g, '$1')
  if (!WAIT_SLEEP.test(text)) return false
  const parts = text
    .split(/;|&&|\|\||\n/)
    .map(part => part.trim().replace(/^!\s*/, ''))
    .filter(Boolean)
  return parts.every(part => {
    const s = part
      .replace(/^(do|then|else)\s+/i, '')
      // A redirect at its end (2>/dev/null, > nul, 2>&1) changes nothing about what it does.
      .replace(/(\s+\d?>&?\s*\S+)+$/, '')
      .trim()
    // Each piece of a pipe waits too ("echo x | tee log" writes a file).
    return LOOP_HEAD.test(s) || s.split('|').every(piece => WAIT_STEP.test(piece.trim()))
  })
}

export function addTask(m: Model, task: Omit<Task, 'point' | 'steps' | 'actions' | 'coveredBy' | 'message' | 'ended' | 'state' | 'updated' | 'pid' | 'heartbeat' | 'script' | 'pointName'> & Partial<Task>, now: number) {
  if (m.tasks.some(t => t.id === task.id)) return
  // A command that only waits (a wake-up timer, a poll for a file) is no work: off the bar, its track too.
  const waits = (task.kind === 'shell' || task.kind === 'task') && isWaitOnly(task.command ?? '')
  m.tasks.push({
    point: matchingPoint(m, task.name, now),
    pointName: null,
    steps: [],
    actions: 0,
    coveredBy: null,
    message: null,
    ended: null,
    state: 'running',
    updated: now,
    pid: null,
    heartbeat: false,
    script: null,
    ...task,
    // A name or command with a code in it is kept with "[code]" in its place.
    name: scrubSecrets(task.name),
    command: task.command ? scrubSecrets(task.command) : (task.command ?? null),
    service: isServiceWork(task) || waits,
    ...(waits ? { waits } : {}),
    startCall: m.calls ?? 0,
  })
  const added = m.tasks[m.tasks.length - 1]!
  if (!added.service) tellEarlyWork(m, added.name, added.point)
}

/**
 * A task ends: done or failed, once. A job the bar ends itself (not by its own file saying so) has its end written to
 * its file afterwards; every ended job is remembered, so a re-read never brings it back. An agent's end takes its own
 * work with it (holdAgentWork). Shown work gets its line in "Done so far" and, when it ran long, a toast and the flash.
 */
export function endTask(m: Model, t: Task, ok: boolean, now: number, fx: Effect[], message?: string, isFileEnded = false) {
  if (isFinal(t)) return
  t.state = ok ? 'done' : 'failed'
  t.ended = now
  t.pausedAt = null
  if (message) t.message = message
  for (const s of t.steps) if (s.state === 'running') s.state = ok ? 'done' : 'failed'
  if (t.kind === 'job') {
    rememberClosed(m, t)
    t.endedByFile = isFileEnded
    if (!isFileEnded) fx.push({ kind: 'closeFile', id: t.id, ok, ended: now, message: t.message, seen: t.updated })
  }
  if (t.kind === 'agent') holdAgentWork(m, t, ok, now, fx, message)
  // A command that a helper job reports, stopped or failed: the job's script stopped with it. (A job is covered by
  // its redo instead, which goes on.)
  const isCommand = t.kind === 'shell' || t.kind === 'task'
  const job = !ok && isCommand && t.coveredBy ? m.tasks.find(o => o.id === t.coveredBy) : undefined
  if (job) endTask(m, job, false, now, fx, message ?? 'stopped')
  // A wait (a wake-up timer) was never work, nor is an earlier list's job this list's: their ends are no news either.
  if (t.coveredBy || t.owner || t.waits || t.older) return
  announce(m, t, ok, now, fx, message)
}

/**
 * An agent's end, for the work of its own that runs without a process to watch: its background commands (their ends
 * go to the agent, never to this chat) end with it. Its step-by-step jobs go silent when it finished (they may yet
 * report: it can come back), and end with it when it was stopped or failed, quiet ones too. All of it reopens if the
 * agent acts again (reviveAgent).
 */
function holdAgentWork(m: Model, agent: Task, ok: boolean, now: number, fx: Effect[], message?: string) {
  for (const o of m.tasks) {
    if (o.owner !== agent.id || o.pid !== null || isFinal(o) || (ok && o.state !== 'running')) continue
    if (o.kind === 'job' && ok) pause(o, now)
    else endTask(m, o, ok, now, fx, message)
    o.heldBy = agent.id
  }
}

/** An end (or a quiet spell) undone: the task runs again, with nothing left of how it ended. */
function reopen(t: Task) {
  Object.assign(t, { state: 'running', ended: null, message: null, pausedAt: null, heldBy: null, endedByFile: false })
}

/** An agent taken for ended (or between turns) acts again: it runs, and the work its end closed reopens. */
export function reviveAgent(m: Model, agent: Task) {
  if (isPaused(agent)) resume(agent)
  else if (isFinal(agent)) reopen(agent)
  for (const o of m.tasks) if (o.heldBy === agent.id) reopen(o)
}

/**
 * An end in "Done so far" (one line a task: an end after a revival replaces its earlier line) and, for work that ran
 * long, a toast and the taskbar flash, once a task.
 */
function announce(m: Model, t: Task, ok: boolean, now: number, fx: Effect[], message?: string) {
  m.log = m.log.filter(entry => entry.id !== t.id)
  m.log.push({ text: `${t.name} · ${ok ? fmt(now - t.started) : (message ?? 'stopped')}`, ok, at: now, id: t.id })
  if (t.announced || now - t.started <= TOAST_AFTER_MS) return
  t.announced = true
  fx.push({ kind: 'toast', text: `${ok ? 'Finished' : 'Stopped'}: ${t.name} · ${fmt(now - t.started)}` }, { kind: 'attention' })
}

/** A job the bar ended itself reports again: it runs, its line in "Done so far" goes (its real end writes a new one). */
export function reopenJob(m: Model, t: Task) {
  reopen(t)
  delete m.closedJobs[t.id]
  m.log = m.log.filter(entry => entry.id !== t.id)
}

/** A job the bar no longer holds as running: its file's report then, so a re-read of the same report is history. */
export function rememberClosed(m: Model, t: Task) {
  if (t.kind === 'job') m.closedJobs[t.id] = Math.max(m.closedJobs[t.id] ?? 0, t.updated)
}

/** Takes tasks off the bar (keeping those `keep` says), remembering the jobs among them (rememberClosed). */
export function dropTasks(m: Model, keep: (t: Task) => boolean) {
  for (const t of m.tasks) if (!keep(t)) rememberClosed(m, t)
  m.tasks = m.tasks.filter(keep)
}
