// PulseWise · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Holds: the progress helper's job files: read, turned into tasks, linked to the agent, command or redo they belong to.
// Needs: chat, model, points, points-match, secrets, work-tasks.
// Gives: fetchJobs, readChanged, applyJobFile, jobToTask, followJobs.

import type { Model, Task, TaskStep } from '../types'

import { host, jobsDir, session } from './chat'
import { isFinal, LINGER_MS, resume, tell } from './model'
import type { Api, Effect, JobFile } from './model'
import { countJob, jobCounts } from './points'
import { isNamedLike, isOfEarlierList, leftoverPoint, nameFit, nameWords, pointFor, sharedWords, taskWords, tellEarlyWork } from './points-match'
import { scrubSecrets } from './secrets'
import { endTask, rememberClosed, reopenJob } from './work-tasks'

const seenMtime = new Map<string, number>()

/** A reload starts from a clean slate: every job file is read again. */
export function resetJobs() {
  seenMtime.clear()
}

/**
 * What Claude reads when a job does the same work as its count on point `index` (countJob): the bar shows that work
 * once, as the job, so the same pieces are never counted twice. '' when no job carries it.
 */
export function carrierText(m: Model, index: number): string {
  const job = countJob(m, index)
  if (!job) return ''
  return jobCounts(job)
    ? ` Job "${job.name}" counts these same pieces, so its count is what the bar shows for point ${index + 1}: don't count them again.`
    : ` Job "${job.name}" does this work and prints no count of its own, so it shows with this count as the point's one part; feed its step instead (\`progress.py step "${job.name}" "${job.steps[0]?.name ?? job.name}" <done> <total> --unit <things>\`) and the bar follows the job.`
}

/** What Claude reads when a job joins a point it counted (countJob): the job is the point's one part from now on. */
const joinedNote = (job: Task, index: number) =>
  `"${job.name}" does point ${index + 1}'s work, so it shows as that point's one part: with its own count once it prints one, with yours until then. Don't count the same pieces on the point as well; a command that prints no count is fed through its step (\`progress.py step "${job.name}" "<step>" <done> <total> --unit <things>\`).`

/** A job file's steps, as the model keeps them. */
const stepsOf = (d: JobFile): TaskStep[] =>
  d.steps.map(s => ({
    name: s.name,
    state: s.state,
    done: s.done,
    total: s.total,
    started: s.started,
    ended: s.ended,
    estMs: s.est_ms ?? null,
    weight: s.weight ?? null,
    unit: s.unit ?? null,
    spentMs: s.spent_ms ?? 0,
    fromDone: s.from_done ?? 0,
  }))

/** What a job file says, as the model keeps it: the same fields for a job first seen and for one read again. */
const progressOf = (d: JobFile) => ({
  // A job file from an older helper may hold a code in its name or command line: kept with "[code]" in its place.
  name: scrubSecrets(d.name),
  pointName: d.point,
  started: d.started,
  steps: stepsOf(d),
  command: d.argv ? scrubSecrets(d.argv) : d.argv,
  script: d.script,
  pid: d.pid,
  heartbeat: d.heartbeat,
  ttl: d.ttl_ms ?? null,
  updated: d.updated,
  message: d.message,
  noCount: d.uncounted === true,
})

/** What Claude reads, once, of a `run` job whose command prints no count (its file's `uncounted`). */
const noCountNote = (t: Task) =>
  `"${t.name}" has printed output for half a minute with no count in it (no N/M, NN% or time= line), so the bar can't move it. Feed it as items finish, from another shell: \`progress.py step "${t.name}" "${t.steps[0]?.name ?? t.name}" <done> <total> --unit <things>\` (or wrap its loop in Python with \`progress.track\`); next time, \`progress.py run --count-lines "<regex>" --total N\` counts one item per line the regex matches.`

/** A running job marked uncounted that still has no count: Claude is told once (noCountNote). */
function tellNoCount(m: Model, t: Task) {
  if (t.state !== 'running' || !t.noCount || t.noCountTold || jobCounts(t)) return
  t.noCountTold = true
  tell(m, noCountNote(t))
}

/** A job file first seen, as a running task (its file's end, if it says one, is applied after: applyJobFile). */
export function jobToTask(m: Model, d: JobFile): Task {
  // A job of an earlier list joins a point by its name only: a number, or the point running now, is other work.
  const older = isOfEarlierList(m, d.started)
  const point = older ? leftoverPoint(m, d.name) : pointFor(m, d.point, d.started, d.name)
  tellEarlyWork(m, d.name, point)
  return {
    ...progressOf(d),
    id: d.id,
    kind: 'job',
    point,
    ended: null,
    state: 'running',
    actions: 0,
    coveredBy: null,
    ...(older ? { older } : {}),
  }
}

// A heartbeat job's file this old when the bar first sees it: its script is long gone (a crash, a power cut, a
// restart), so it is history, unless it reports again.
const LONG_GONE_MS = 10 * 60_000

/** A job past its time without a report: a job with no process to watch, past its ttl (30 minutes by default). */
export const isOverdue = (t: Task, now: number) => t.kind === 'job' && t.pid === null && now - t.updated > (t.ttl ?? 30 * 60_000)

// A silent job with no report for this long leaves the bar as stopped (settleOverdue).
export const SILENT_CAP_MS = 2 * 60 * 60_000

/**
 * One job file read afresh, applied to the model:
 *   new to the bar     added and linked (to the command it reports, the agent that runs it, the stopped job it
 *                      redoes) unless it is history: ended before the bar saw it or under an earlier list, ended or
 *                      taken off by this bar already (closedJobs) with no report since, or long gone at first sight;
 *                      one of an earlier list still running joins a point by its name only (older)
 *   ended in the bar   left alone (the same report read again never reopens it), unless the bar ended it itself (its
 *                      process looked gone, it was stopped) and its own file reports running since: it lives after all
 *   still open         takes the file's progress; a silent job runs again when the file has reported since; the file's
 *                      own end ends it
 */
export function applyJobFile(m: Model, d: JobFile, now: number, fx: Effect[]): boolean {
  const existing = m.tasks.find(t => t.id === d.id)
  if (!existing) {
    const closed = m.closedJobs[d.id]
    if (closed !== undefined && d.updated <= closed) return false
    // A job that ended before this bar saw it is history, not news; so is an ended job of an earlier list, however
    // lately its file was written: its failure belongs to that list, never to the points of this one.
    if (d.state !== 'running' && (now - (d.ended ?? 0) > LINGER_MS || isOfEarlierList(m, d.started))) return false
    const task = jobToTask(m, d)
    const isLongGone = d.state === 'running' && (d.pid !== null && d.heartbeat ? now - d.updated > LONG_GONE_MS : isOverdue(task, now))
    if (isLongGone) {
      rememberClosed(m, task)
      return true
    }
    m.tasks.push(task)
    linkToShell(m, task)
    linkToAgent(m, task)
    linkRedo(m, task, d.redoes ?? null, now, fx)
    if (d.state !== 'running') endTask(m, task, d.state === 'done', d.ended ?? now, fx, d.message ?? undefined, true)
    // A job joining a point Claude counted, doing that same work: Claude is told it is the point's one part now.
    else if (task.point >= 0 && countJob(m, task.point)?.id === task.id) tell(m, joinedNote(task, task.point))
    tellNoCount(m, task)
    return true
  }
  const hasReported = d.updated > existing.updated
  if (isFinal(existing)) {
    if (existing.endedByFile || d.state !== 'running' || !hasReported) return false
    reopenJob(m, existing)
  }
  Object.assign(existing, { ...progressOf(d), updated: Math.max(existing.updated, d.updated) })
  // Not yet linked to the command that runs it (the bar read the job before the command came in): tried again at each
  // report.
  if (existing.state === 'running' && !m.tasks.some(t => t.coveredBy === existing.id)) linkToShell(m, existing)
  if (existing.state === 'silent' && hasReported) resume(existing)
  if (d.state !== 'running') endTask(m, existing, d.state === 'done', d.ended ?? now, fx, d.message ?? undefined, true)
  tellNoCount(m, existing)
  return true
}

/** A job's script name too common to tell which command started it: an interpreter or a shell, with or without .exe. */
const isGenericScript = (script: string) => /^(python[\d.]*|py|node|deno|bun|npx|npm|bash|sh|zsh|cmd|powershell|pwsh|claude|-c)(\.exe)?$/i.test(script.trim())

/**
 * The script that tells which command started a job: the one its helper names, or, when that is only an interpreter or
 * a shell ("bash", "python"), the first file its command line runs ("bash C:/tmp/retest.sh" gives "retest.sh"). Empty
 * when neither tells.
 */
function jobScript(job: Task): string {
  const script = (job.script ?? '').trim()
  if (script && !isGenericScript(script)) return script
  for (const word of (job.command ?? '').split(/\s+/)) {
    const file = word.replace(/^["']+|["']+$/g, '').split(/[\\/]/).pop() ?? ''
    if (!file.startsWith('-') && /\.[A-Za-z0-9]+$/.test(file) && !isGenericScript(file)) return file
  }
  return ''
}

/**
 * A job started by a background agent joins that agent's bar: the agent whose own command started it (named the job,
 * or ran its script), else the agent whose name fits the job's best, never just the first named alike ("Site layers
 * and menus (build f)" goes to the agent of that name, not to an earlier "Site shows in the Library (build e)").
 */
function linkToAgent(m: Model, job: Task) {
  if (job.owner) return
  const mine = nameWords(job.name)
  const script = jobScript(job)
  const agents = m.tasks.filter(t => t.kind === 'agent' && !isFinal(t))
  const isStartedBy = (agent: Task) => (agent.commands ?? []).some(command => command.includes(job.name) || (!!script && script !== 'progress.py' && command.includes(script)))
  let best = agents.find(isStartedBy)
  if (!best) {
    let bestFit = 0
    for (const agent of agents) {
      const theirs = taskWords(agent.name)
      const fit = isNamedLike(mine, theirs) ? nameFit(mine, theirs) : 0
      if (fit > bestFit) {
        best = agent
        bestFit = fit
      }
    }
  }
  if (!best) return
  job.owner = best.id
  if (!job.pointName) job.point = best.point
}

/**
 * An agent sits on the point its own progress jobs report (their `--point`): one whose jobs all lie elsewhere moves to
 * its newest job's point. Its words, or a follow-up's, are only a guess; the job is the agent's own word. An agent with
 * a job on its point stays (its other jobs show on their own beats), unless that point is ticked done with its jobs
 * there ended: the agent goes on to its running job's point, else the first open point its brief handed it, so the
 * done point shows done (not running through the agent). True when one moved.
 */
export function followJobs(m: Model): boolean {
  let changed = false
  for (const agent of m.tasks) {
    if (agent.kind !== 'agent' || isFinal(agent)) continue
    const jobs = m.tasks.filter(o => o.owner === agent.id && o.kind === 'job' && o.point >= 0).sort((a, b) => b.started - a.started)
    const isOpen = (i: number) => !!m.points[i] && m.points[i]?.state !== 'done'
    if (m.points[agent.point]?.state === 'done' && !jobs.some(o => o.point === agent.point && !isFinal(o))) {
      const next = jobs.find(o => !isFinal(o) && isOpen(o.point))?.point ?? agent.briefedOn?.points.find(isOpen)
      if (next !== undefined && next !== agent.point) {
        agent.point = next
        changed = true
      }
      continue
    }
    const newest = jobs[0]
    if (!newest || jobs.some(o => o.point === agent.point)) continue
    agent.point = newest.point
    changed = true
  }
  return changed
}

/**
 * A job that redoes a stopped one takes its place: the stopped job leaves the bars and the point counts the redo.
 * Named outright (redoes, by id or name), or found: a stopped job in the same point, started before it within 3
 * hours, whose name shares at least two telling words with this one ("Cut out the 4 fills" / "... legs fill").
 */
function linkRedo(m: Model, job: Task, redoes: string | null, now: number, fx: Effect[]) {
  let old: Task | undefined
  if (redoes) {
    old =
      m.tasks.find(one => one.id === redoes && one.id !== job.id) ??
      m.tasks.filter(one => one.id !== job.id && one.name === redoes).sort((a, b) => b.started - a.started)[0]
  } else {
    // A stopped job of the same name, wherever it was, else one in the same point clearly continuing it.
    const stopped = m.tasks
      .filter(one => one.id !== job.id && one.kind === 'job' && one.state === 'failed' && !one.coveredBy && one.started < job.started)
      .sort((a, b) => b.started - a.started)
    old =
      stopped.find(one => one.name === job.name) ??
      stopped.find(one => one.point === job.point && now - (one.ended ?? one.started) < 3 * 60 * 60_000 && sharedWords(one.name, job.name) >= 2)
  }
  if (!old || old.coveredBy) return
  // Hidden first (superseded), so a stopped record that still says running is closed without a second line in "Done
  // so far", and its file is marked ended.
  old.coveredBy = job.id
  if (!isFinal(old)) endTask(m, old, false, now, fx, 'redone')
  job.redoOf = old.name
  if (redoes && !job.pointName) job.point = old.point
}

/**
 * A helper job started by a background command reports that command's progress, so the two show as one bar: the
 * command runs the job's script, or names the job (progress.py run --name "<name>"), and started before it. Failing
 * that (a script that runs the helper itself), the one command of Claude's own running in the job's point (any point,
 * for a job that has none) since before it whose name shares a telling word with the job's ("Run the full retest"
 * and "Retest A"). A command whose job has ended takes the next one its script starts ("Retest B" after "Retest A").
 */
function linkToShell(m: Model, job: Task) {
  const script = jobScript(job)
  const names = [`"${job.name}"`, `'${job.name}'`]
  const isItsCommand = (command: string) => (!!script && command.includes(script)) || names.some(name => command.includes(name))
  const isOpenShell = (t: Task) => {
    if (t.kind !== 'shell' || t.state !== 'running' || t.started > job.started + 2000) return false
    if (!t.coveredBy) return true
    const before = m.tasks.find(one => one.id === t.coveredBy)
    return !!before && before.id !== job.id && before.kind === 'job' && isFinal(before) && before.started <= job.started
  }
  const named = m.tasks.find(t => isOpenShell(t) && isItsCommand(t.command ?? ''))
  // A command that already had a job takes the next one wherever the list stands; a new link stays within the job's point.
  const alone = m.tasks.filter(t => isOpenShell(t) && !t.owner && (job.point < 0 || t.point === job.point || !!t.coveredBy) && nameFit(taskWords(job.name), taskWords(t.name)) > 0)
  const shell = named ?? (alone.length === 1 ? alone[0] : undefined)
  if (!shell) return
  shell.coveredBy = job.id
  if (!job.pointName) job.point = shell.point
}

/**
 * The JSON files in `dir` written since this bar last read them (by their mtime, kept in `seen`), parsed; dot files
 * left out; null when the folder could not be listed. A file that does not parse (being written) is read again next time.
 */
export async function readChanged<T>($: Api, dir: string, seen: Map<string, number>): Promise<T[] | null> {
  let entries: { name: string; kind: string; mtimeMs: number }[] = []
  try {
    entries = await $.fs.list(dir)
  } catch {
    return null
  }
  const files: T[] = []
  for (const entry of entries) {
    if (entry.kind !== 'file' || !entry.name.endsWith('.json') || entry.name.startsWith('.')) continue
    if (seen.get(entry.name) === entry.mtimeMs) continue
    seen.set(entry.name, entry.mtimeMs)
    try {
      const d: unknown = JSON.parse(await $.fs.read(`${dir}/${entry.name}`))
      if (d && typeof d === 'object') files.push(d as T)
    } catch {
      seen.delete(entry.name)
    }
  }
  return files
}

/**
 * This chat's job files written since the last read, parsed: its session's, under its own host chat (a job of the
 * same session id started under another chat of the app is that chat's). Applied later, by applyJobFile.
 */
export async function fetchJobs($: Api): Promise<JobFile[]> {
  const files = (await readChanged<JobFile>($, jobsDir, seenMtime)) ?? []
  // (An older helper writes a point given as a number as it is.)
  return files.filter(d => d.session === session && (!host || !d.host_session || d.host_session === host)).map(d => ({ ...d, point: d.point == null ? null : String(d.point) }))
}
