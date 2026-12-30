// PulseWise · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Holds: the time log of finished lists, and what it says about how Claude's estimates turn out.
// Needs: chat, model.
// Gives: logList, etaRecord, ratiosFrom, correctedList, correctedPoint, appendEtaLog, learnMachine, listTimes.

import type { Model } from '../types'

import { chatTitle, folderName, home, project } from './chat'
import type { Api, Effect, EtaRecord } from './model'

/** This computer's name and the chat's model, for the time log (where a line comes from), and the log's hint. */
export async function learnMachine($: Api) {
  machine = ((await $.env.get('COMPUTERNAME')) ?? (await $.env.get('HOSTNAME')) ?? '').trim()
  if (!machine)
    machine = await $.process
      .run(['hostname'], { timeoutMs: 5000 })
      .then(ran => ran.stdout.trim())
      .catch(() => '')
  modelName = await $.session.model().catch(() => '')
  await readEtaLog($)
}

// The time log, and what it says about Claude's estimates so far (read at the start and after each line written).
const etaLog = () => `${home}/.claude/progress/eta-log.jsonl`
export let machine = ''
export let modelName = ''
/**
 * Real time over estimated: for whole lists, for every point (`point`), and for the points whose time was Claude's own
 * (`own`) apart from those with background work (`run`): Claude's guesses for its own calls run far longer than its
 * guesses for builds, renders, tests and agents. `longest`: the most minutes an estimate on record had.
 */
export type EtaRatios = { list: number | null; point: number | null; own: number | null; run: number | null; longest: number }
// The log's last lines, kept so the ratios follow a change of model in the chat.
export let etaLines: string[] = []

/** A reload starts from a clean slate: the log is read again. */
export function resetTimeLog() {
  machine = ''
  modelName = ''
  etaLines = []
}

/** The model the chat runs on now. */
export function setModelName(name: string) {
  modelName = name
}
// A model's own record counts alone from this many finished lists and points; until then every model's does.
const OWN_LISTS = 5
const OWN_POINTS = 10
// The fewest lists and points a ratio is taken from.
const LISTS = 3
const POINTS = 5
// Newer lines count more: a list's weight halves every this many newer lists (chosen by replaying the time log).
const HALF_LIFE = 10
// A logged list whose points' estimates add up to more than this many times its own grew after it was estimated.
const GROWN_TIMES = 3
// One whose own estimate is more than this many times its points' together lost points after it was estimated.
const CUT_TIMES = 2

/**
 * The middle one of some ratios, given oldest first, those of recent lists counting more: a ratio's weight halves every
 * HALF_LIFE lists newer than its own (`line`: a list's points are all as old as it).
 */
const recentMedian = (ratios: { value: number; line: number }[]) => {
  const lines = [...new Set(ratios.map(one => one.line))]
  const newer = new Map(lines.map((line, i) => [line, lines.length - 1 - i]))
  const weighed = ratios.map(one => ({ value: one.value, weight: 0.5 ** ((newer.get(one.line) ?? 0) / HALF_LIFE) })).sort((a, b) => a.value - b.value)
  const half = weighed.reduce((sum, one) => sum + one.weight, 0) / 2
  let sum = 0
  for (const [i, one] of weighed.entries()) {
    sum += one.weight
    const next = weighed[i + 1]
    // The middle falls between two values: halfway.
    if (next && Math.abs(sum - half) < 1e-9) return (one.value + next.value) / 2
    if (sum > half) return one.value
  }
  return weighed.at(-1)?.value ?? 1
}

/**
 * What a logged list says about Claude's estimates of whole lists: real time over estimated. From the plan where one
 * came after the first estimate: the time the list still took over the plan's minutes. Null when it can't say: not
 * finished, not estimated, no time left after its plan, an older line whose points came later (their estimates add up to
 * several times the list's own, which was made for a shorter one), or a list cut short (points taken off it, so the
 * ones left add up to far less than its estimate).
 */
function listRatio(r: Partial<EtaRecord>): number | null {
  if (!r.complete || !r.estimate_min || !r.actual_min) return null
  if (r.plan) {
    // Finished as its plan came: the plan says nothing, and the first estimate was for a shorter list.
    const left = r.actual_min - r.plan.ran_min
    return r.plan.estimate_min > 0 && left > 0 ? left / r.plan.estimate_min : null
  }
  const points = r.points ?? []
  const byPoints = points.reduce((sum, p) => sum + (p.estimate_min ?? 0), 0)
  const isCut = points.length > 0 && points.every(p => p.estimate_min != null) && r.estimate_min > CUT_TIMES * byPoints
  return isCut || byPoints > GROWN_TIMES * r.estimate_min ? null : r.actual_min / r.estimate_min
}

// A line written when a spare session's folder was still taken for the project (realProject): its project isn't known.
const SPARE_NAME = /^spare-[A-Za-z0-9]{6}$/

/**
 * What the time log (its lines, oldest first) says about Claude's estimates: real time over estimated, for lists and
 * for points, recent ones counting more; null until there are LISTS / POINTS of them. PulseWise applies it to each
 * new estimate itself (applyEstimate) rather than asking Claude to keep it in mind. The nearest work counts: first
 * `forModel`'s own lines, once there are OWN_LISTS / OWN_POINTS of them (models estimate and work at their own pace),
 * else every model's; of those, this chat's (`near.chat`, its title) once there are enough, else the project's
 * (`near.project`, its folder's name), else all.
 */
export function ratiosFrom(lines: string[], forModel = '', near: { chat?: string; project?: string } = {}): EtaRatios {
  type Ratio = { value: number; line: number; model?: string; chat?: string; project: string; isRun?: boolean }
  let longest = 0
  const lists: Ratio[] = []
  const points: Ratio[] = []
  for (const [i, line] of lines.entries()) {
    try {
      const r = JSON.parse(line) as Partial<EtaRecord>
      const from = { line: i, model: r.model, chat: r.chat, project: SPARE_NAME.test(r.project ?? '') ? '' : folderName(r.project ?? '') }
      const list = listRatio(r)
      if (list !== null) {
        lists.push({ ...from, value: list })
        longest = Math.max(longest, r.plan ? r.plan.estimate_min : (r.estimate_min ?? 0))
      }
      for (const p of r.points ?? []) if (p.done && p.estimate_min && p.actual_min) points.push({ ...from, value: p.actual_min / p.estimate_min, isRun: p.runs ?? p.jobs > 0 })
    } catch {
      // A line cut short or from a newer format: skipped.
    }
  }
  const nearest = (all: Ratio[], enough: number, ownEnough: number) => {
    const own = all.filter(one => !!forModel && one.model === forModel)
    const from = own.length >= ownEnough ? own : all
    const pools = [from.filter(one => !!near.chat && one.chat === near.chat), from.filter(one => !!near.project && one.project === near.project), from]
    const pool = pools.find(some => some.length >= enough)
    return pool ? recentMedian(pool) : null
  }
  const ofPoints = (some: Ratio[]) => nearest(some, POINTS, OWN_POINTS)
  return { list: nearest(lists, LISTS, OWN_LISTS), point: ofPoints(points), own: ofPoints(points.filter(p => !p.isRun)), run: ofPoints(points.filter(p => p.isRun)), longest }
}

/**
 * Claude's minutes for a whole list, corrected by its past ones; null with too few on record. `runShare`: how much of it
 * (0 to 1) is points that a machine, an agent or another chat works through, corrected by how those turned out, never
 * more than the rest is. Minutes beyond the longest estimate on record are kept as said: nothing is known of such lists.
 */
export function correctedList(minutes: number, runShare: number, ratios: EtaRatios): number | null {
  if (ratios.list === null) return null
  const run = Math.max(ratios.list, ratios.run ?? 0, ratios.run === null ? 0 : (ratios.own ?? 0))
  const ratio = ratios.list * (1 - runShare) + run * runShare
  const known = ratio < 1 ? Math.min(minutes, ratios.longest) : minutes
  return known * ratio + (minutes - known)
}

/** The same for one point; `isRun`: whether Claude marked it as such work (undefined when it marked none on the list). */
export function correctedPoint(minutes: number, isRun: boolean | undefined, ratios: EtaRatios): number | null {
  const ratio = (isRun === undefined ? null : isRun ? ratios.run : ratios.own) ?? ratios.point
  return ratio === null ? null : minutes * ratio
}

/** Reads the time log again (its last 400 lines) for the ratios the next estimate is corrected by. */
async function readEtaLog($: Api) {
  if (!home) return
  try {
    const text = String(await $.fs.read(etaLog()))
    etaLines = text.split('\n').filter(Boolean).slice(-400)
  } catch {
    etaLines = []
  }
}

/**
 * Adds a line to the time log (the file read and written whole: one short line per list). Chats finish lists at the same
 * moment, so it is written only while the file stands as it was read, else read again; a file caught empty or half
 * written (shorter than it is said to be) is never written back.
 */
export async function appendEtaLog($: Api, record: EtaRecord) {
  if (!home) return
  for (let attempt = 0; attempt < 8; attempt += 1) {
    try {
      const stat = (await $.fs.exists(etaLog())) ? await $.fs.stat(etaLog()) : null
      const before = stat ? String(await $.fs.read(etaLog())) : ''
      if (stat === null || new TextEncoder().encode(before).length >= stat.size) {
        const text = `${before}${before && !before.endsWith('\n') ? '\n' : ''}${JSON.stringify(record)}\n`
        const wrote = await $.fs.write(etaLog(), text, { ifVersion: stat?.version ?? 0 })
        if (wrote.isSet) return await readEtaLog($)
      }
    } catch {
      // Kept waiting, or refused: tried again.
    }
    await new Promise<void>(resolve => $.clock.after(60 * (attempt + 1), resolve))
  }
  // Not written this time: the list's times are lost, nothing else.
}

/** A list's whole real time: from its first start to its last end (or now), less its waits for the person. */
export function listTimes(m: Model, now: number): { actualMs: number; waitedMs: number } {
  const starts = m.points.map(p => p.started ?? p.seenAt).filter((at): at is number => at != null)
  const ends = m.points.map(p => p.ended ?? (p.state === 'done' ? null : now)).filter((at): at is number => at != null)
  if (!starts.length) return { actualMs: 0, waitedMs: m.list?.heldMs ?? 0 }
  const span = Math.max(...ends, Math.min(...starts)) - Math.min(...starts)
  const waitedMs = Math.min(span, m.list?.heldMs ?? 0)
  return { actualMs: span - waitedMs, waitedMs }
}

/** The time log's line for the current list, finished or replaced: Claude's estimates beside the real times (exported for the tests). */
export function etaRecord(m: Model, now: number): EtaRecord | null {
  const list = m.list
  if (!list || list.logged || !m.points.length || !m.points.some(p => p.started != null || p.seenAt != null)) return null
  const minutes = (ms: number) => Math.round(ms / 6000) / 10
  const { actualMs, waitedMs } = listTimes(m, now)
  return {
    v: 1,
    at: new Date(now).toISOString(),
    machine,
    model: modelName,
    chat: chatTitle,
    project: folderName(project),
    heading: list.heading ?? null,
    complete: m.points.every(p => p.state === 'done'),
    estimate_min: list.estimateMin,
    corrected_min: list.correctedMin ?? null,
    plan: list.plan ? { estimate_min: list.plan.estimateMin, corrected_min: list.plan.correctedMin, ran_min: minutes(list.plan.ranMs) } : null,
    actual_min: minutes(actualMs),
    waited_min: minutes(waitedMs),
    points: m.points.map((p, i) => {
      const start = p.started ?? p.seenAt ?? null
      const end = p.ended ?? (start !== null ? now : null)
      const ran = start !== null && end !== null ? Math.max(0, end - start - (p.heldMs ?? 0)) : null
      const count = p.count && !p.count.none ? { done: p.count.done, total: p.count.total, unit: p.count.unit } : null
      return {
        name: p.name,
        done: p.state === 'done',
        estimate_min: p.estimateMin ?? null,
        corrected_min: p.correctedMin ?? null,
        actual_min: ran === null ? null : minutes(ran),
        count,
        jobs: m.tasks.filter(t => t.point === i && !t.coveredBy).length,
        ...(p.isRun === undefined ? {} : { runs: p.isRun }),
      }
    }),
  }
}

/** The current list, once it has run, written to the time log (finished, or replaced by a new list): once. */
export function logList(m: Model, now: number, fx: Effect[]) {
  const record = etaRecord(m, now)
  if (!record || !m.list) return
  m.list.logged = true
  fx.push({ kind: 'logList', record })
}
