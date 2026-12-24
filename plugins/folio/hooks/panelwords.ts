// Folio · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// The panel's rows in words: sizes, times, recall and activity lines, the tasks with their chunks, and the saving's and the folds' lines.
// Needs: chunks, fold, measure, saving, shorten, storeshape.
// Gives: ago, sizeText, entryRef, oldWords, recallLine, TaskGroup, taskGroups, foldState, savingText, foldRows, breakdownRows.

import type { Activity, ChunkRecord, FoldDrop, PickerView, TaskStatus } from '../types'
import { shortTokens } from './chunks'
import { partNos, runs } from './fold'
import { realOf, summaryTokens } from './measure'
import { plainBreakdown, pointTokens, savedOf, SAVING_VERSION, savingBreakdown, savingFigure, worthOf } from './saving'
import type { BreakdownRow } from './saving'
import { isOutputQuery, outputLabel } from './shorten'
import { isShown } from './storeshape'

export function ago(at: number): string {
  const minutes = Math.round((Date.now() - at) / 60_000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`

  return `${Math.round(minutes / 60)} h ago`
}

// A chunk's size word for word and, once it has a summary that can stand in
// for it, the summary's size, in real tokens: "17k → 3k".
export function sizeText(v: PickerView, c: ChunkRecord): string {
  const hasSummary = c.isSummarised && c.decision !== 'keep' && c.status !== 'compacted'
  const size = shortTokens(realOf(v, c.tokens))

  return hasSummary ? `${size} → ${shortTokens(realOf(v, summaryTokens(c)))}` : size
}

// The part numbers of a few chunks, as recall names them ("32–33, 35"); ''
// for none, or for more than three, which their own rows number.
function partNumbers(v: PickerView, ids: readonly string[]): string {
  const found = partNos(v.chunks, ids)

  return found.length === 0 || found.length > 3 ? '' : runs(found)
}

// What a Recent entry is about, by part number; an entry with rows of its own numbers those instead.
export function entryRef(v: PickerView, a: Activity): string {
  return a.ref ?? ((a.items?.length ?? 0) === 0 ? partNumbers(v, a.chunkIds) : '')
}

// Saved activity text (an entry, its detail, a recall line) in the words Folio
// uses now; every older wording is rewritten here, so the next change finds it
// in one place (the saved text stays as it is). Folio says "chunk": a Folio
// from 2026-11-21 to 2026-12-07 saved "part" ("Recall · part 32 card" reads
// "Recall · chunk 32 card"), and an older recall line named its query
// "Recalled “part 32”". An older Folio's folds counted side messages tidied,
// which no longer show.
export function oldWords(text: string): string {
  return text
    .replace(/^(Folded|Restored) (\d+) part(s?)\b/, '$1 $2 chunk$3')
    .replace(/^(Stripped long tool calls in \d+) part(s?)$/, '$1 chunk$2')
    .replace(/^(\d+) part(s?) as summaries/, '$1 chunk$2 as summaries')
    .replace(/^Recall · part(s?) /, 'Recall · chunk$1 ')
    .replace(/^Recalled “(?:chunk|part) /i, 'Recalled “chunk ')
    .replace(/ and tidied \d+ side messages?$/, '')
}

// A recall's one line in Recent activity, and the chunks it read when the line
// doesn't name them ("Recall · 3 passages" and "66, 74"). An older Folio wrote
// "Recalled “<query>”" with how it answered; it reads in the same form.
export function recallLine(v: PickerView, a: Activity): { line: string; parts: string } {
  const parts = a.ref ?? runs(partNos(v.chunks, a.chunkIds))
  const text = oldWords(a.text)
  const old = /^Recalled “(.*)”$/.exec(text)
  if (old === null) return { line: text, parts }
  const query = old[1]!
  // A chunk's card or words named the chunk; words found for a query were passages.
  if ((a.detail === 'card' || a.detail === 'word for word') && /^chunk /i.test(query)) return { line: `Recall · ${query} ${a.detail}`, parts: '' }
  if (a.detail === 'passages' || a.detail === 'word for word') return { line: `Recall · ${a.chunkIds.length} passage${a.chunkIds.length === 1 ? '' : 's'}`, parts }
  if (a.detail === 'by number') return { line: `Recall · chunk ${query.replace(/^chunk /, '')} word for word`, parts: '' }
  if (isOutputQuery(query)) return { line: `Recall · ${outputLabel(query)}`, parts: '' }

  return { line: 'Recall · an answer', parts }
}

// The parts by task: each task's parts newest first, the tasks newest first
// by their newest part. Parts with no task here (saved before tasks, or whose
// task is gone) make one group of their own, with no id. Empty chunks (no
// messages) are left out, so a task of nothing else shows no row.
export type TaskGroup = { key: string; id: string; title: string; status: TaskStatus | null; parts: ChunkRecord[] }
export function taskGroups(v: PickerView): TaskGroup[] {
  const tasks = new Map(v.tasks.tasks.map(t => [t.id, t]))
  const groups = new Map<string, TaskGroup>()
  for (const c of [...v.chunks].filter(isShown).sort((a, b) => b.order - a.order)) {
    const task = c.task === undefined ? undefined : tasks.get(c.task)
    const key = task?.id ?? 'none'
    const group = groups.get(key) ?? { key, id: task?.id ?? '', title: task === undefined ? 'Chunks with no task' : task.title || task.topic || 'Waiting for its summary', status: task?.status ?? null, parts: [] }
    group.parts.push(c)
    groups.set(key, group)
  }

  return [...groups.values()]
}

// How much of a task is folded, beside its status: "folded" (every chunk
// folded or compacted), "12 of 20 folded" (some), "not folded yet" (none).
export function foldState(parts: ReadonlyArray<Pick<ChunkRecord, 'status'>>): string {
  const out = parts.filter(c => c.status === 'folded' || c.status === 'compacted').length
  if (out === 0) return 'not folded yet'

  return out === parts.length ? 'folded' : `${out} of ${parts.length} folded`
}

// The real saving (saving.ts) as the panel shows it, in tokens' worth at the
// main model's full input price, a loss as it is: '' until the chat's history
// has been worked out (in the way of counting this Folio uses) and a fold made.
export function savingText(v: Pick<PickerView, 'saving' | 'savingBackfilled'>): string {
  const s = v.saving
  if (s === undefined || v.savingBackfilled !== true || s.version !== SAVING_VERSION || s.folds === 0) return ''

  return savingFigure(worthOf(s, savedOf(s)), true)
}

// The fold list's lines, newest first, a page of FOLDS_PAGE at a time (page 0
// the newest): "Folded at 524.0k" and its time and why at the left, "→ 328.0k
// · −196.0k" at the right; "Folded" and the drop alone where before and after
// weren't logged. Every line fits by being short, never by wrapping.
export function foldRows(drops: readonly FoldDrop[], page = 0, perPage = FOLDS_PAGE): { rows: Array<{ label: string; value: string }>; page: number; pages: number } {
  const whyOf = (d: FoldDrop) => (d.isCold === true || d.why === 'cold' ? 'cold' : d.why === 'ceiling' ? 'warm' : d.why === 'engine' ? 'Claude Code' : (d.why ?? ''))
  const today = new Date().toDateString()
  const timeOf = (t: number | undefined) => {
    if (t === undefined) return ''
    const d = new Date(t)
    const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`

    // Another day: its date alone, so the line stays short.
    return d.toDateString() === today ? hm : `${d.getDate()} ${d.toLocaleString('en-GB', { month: 'short' })}`
  }
  const pages = Math.max(1, Math.ceil(drops.length / perPage))
  const at = Math.min(Math.max(0, page), pages - 1)
  const rows = [...drops]
    .reverse()
    .slice(at * perPage, (at + 1) * perPage)
    .map(d => {
      const took = d.drop > 0 ? `−${pointTokens(d.drop)}` : '—'
      const isKept = d.before !== undefined && d.after !== undefined
      const when = [timeOf(d.time), whyOf(d)].filter(x => x !== '').join(' ')

      return { label: [isKept ? `Folded at ${pointTokens(d.before!)}` : 'Folded', when].filter(x => x !== '').join(' · '), value: isKept ? `→ ${pointTokens(d.after!)} · ${took}` : took }
    })

  return { rows, page: at, pages }
}

// How the real saving came, as the box a press of its figure opens shows it:
// saving.ts savingBreakdown's five priced lines and the total in dollars, or with `isTokens` its four
// plain-token lines (plainBreakdown), the script's own; [] while the saving
// isn't shown.
export function breakdownRows(v: PickerView, isTokens = false): BreakdownRow[] {
  if (v.saving === undefined || savingText(v) === '') return []

  return isTokens ? plainBreakdown(v.saving) : savingBreakdown(v.saving)
}

// How many folds a page of the list shows, newest page first.
const FOLDS_PAGE = 10
