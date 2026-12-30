// PulseWise · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Holds: the other chats on this computer: their files read, this chat's own written, the app's chat records, which were seen.
// Needs: band-segments, band-shown, band-tracks, chat, list-timeleft, live, model, nudge, points, question, work-jobs.
// Gives: readRecords, publish, fetchSideChats, applySideChats, writeSeen, markSeenDirty, openChat.

import type { Model, SideChat } from '../types'

import { detailSegs, isBusy, mainSegs, overall, onlyPartSteps } from './band-segments'
import { lastAskedAt } from './band-shown'
import { lineItems } from './band-tracks'
import { appData, chatTitle, focusedAt, folderName, home, host, isSameFolder, localAppData, project, realProject, session, setOwnRecord } from './chat'
import { listLeft } from './list-timeleft'
import { followPulse } from './live'
import type { Api } from './model'
import { hasNudge } from './nudge'
import { countText, isAsking, isStoppedByPerson, isSubDone, needsPerson, subValue, subViewFraction, subViews } from './points'
import { questionFor } from './question'
import { readChanged } from './work-jobs'

let lastRecordCheck = 0
// The app's folders of chat records, one for each account and organisation used on this computer (findRecordDirs),
// looked for again once a minute: signing in to another account adds one while chats run.
let recordDirs: string[] = []
let lastRecordSearch = 0

// Finished other chats the person has seen in the open panel, and when: they leave a little later. Kept in a file
// every chat shares (seen in one chat is seen), so a restart or a reload does not bring a seen chat back.
export const seenDone = new Map<string, { finished: number; at: number }>()
export let isSeenDirty = false
let seenFileMtime = 0
// Every local chat's record in the app (host id -> what it says): the newest of its records (readRecords).
type ChatRecord = { title: string; focusedAt: number | null; isArchived: boolean; project: string; mtime: number }
const records = new Map<string, ChatRecord>()
// Every record file by its full path, read again when it changed. A chat used under several accounts has one in each
// account's folder.
const recordFiles = new Map<string, ChatRecord & { id: string }>()
// How long a finished chat stays after it was seen in the panel; one never seen nor opened leaves after this cap.
const SEEN_GRACE_MS = 20_000
const UNSEEN_CAP_MS = 2 * 60 * 60_000
let lastPublished = ''
let lastPublishAt = 0

/** A finished chat was seen in the open panel: written to the shared file at the next check (writeSeen). */
export function markSeenDirty() {
  isSeenDirty = true
}

const seenChatMtime = new Map<string, number>()

/** A reload starts from a clean slate: what was read and written of the other chats. */
export function resetChats() {
  lastRecordCheck = 0
  recordDirs = []
  lastRecordSearch = 0
  seenDone.clear()
  isSeenDirty = false
  seenFileMtime = 0
  records.clear()
  recordFiles.clear()
  lastPublished = ''
  lastPublishAt = 0
  seenChatMtime.clear()
}

const chatsDir = () => `${home}/.claude/progress/chats`

/**
 * The app's own folders of chat records (one small JSON file per local chat): every <account>/<organisation> folder.
 * The app has kept them in different places: macOS's Application Support, Windows' %APPDATA%,
 * %LOCALAPPDATA%\\Claude-Data\\<package> for the app from the Microsoft Store, Linux's ~/.config.
 */
async function findRecordDirs($: Api): Promise<string[]> {
  const bases = [`${home}/Library/Application Support`, appData, localAppData, `${home}/.config`].filter(Boolean)
  const roots: string[] = []
  for (const base of bases) {
    roots.push(`${base}/Claude/claude-code-sessions`)
    const packages = await $.fs.list(`${base}/Claude-Data`).catch(() => [])
    for (const entry of packages) if (entry.kind === 'dir') roots.push(`${base}/Claude-Data/${entry.name}/claude-code-sessions`)
  }
  const dirs: string[] = []
  for (const root of roots) {
    if (!(await $.fs.exists(root).catch(() => false))) continue
    for (const account of await $.fs.list(root).catch(() => [])) {
      if (account.kind !== 'dir') continue
      for (const org of await $.fs.list(`${root}/${account.name}`).catch(() => [])) if (org.kind === 'dir') dirs.push(`${root}/${account.name}/${org.name}`)
    }
  }
  return dirs
}

/** Whether record `a` of a chat is newer than its record `b`: opened later (never opened counts as 0), else changed later. */
const isNewerRecord = (a: ChatRecord, b: ChatRecord) => ((a.focusedAt ?? 0) - (b.focusedAt ?? 0) || a.mtime - b.mtime) > 0

/**
 * Every local chat's record in the app (this chat's too), each file read again when it changed, every 5 s at most: its
 * title, when the person last opened it, whether it was archived, and its project folder. Only the signed-in account's
 * record of a chat is kept up to date, so all of it comes from the chat's newest one. This chat's gives its own title,
 * last opening and project.
 */
export async function readRecords($: Api, now: number) {
  if (!host || !home || now - lastRecordCheck < 5000) return
  lastRecordCheck = now
  if (now - lastRecordSearch >= 60_000) {
    lastRecordSearch = now
    recordDirs = await findRecordDirs($).catch(() => recordDirs)
  }
  for (const dir of recordDirs) {
    // A folder that can't be read now is skipped: what it said last stands, and the others still count.
    const entries = await $.fs.list(dir).catch(() => [])
    for (const entry of entries) {
      if (entry.kind !== 'file' || !/^local_.+\.json$/.test(entry.name)) continue
      const path = `${dir}/${entry.name}`
      if (recordFiles.get(path)?.mtime === entry.mtimeMs) continue
      try {
        const record = JSON.parse(await $.fs.read(path)) as { title?: string; lastFocusedAt?: number; isArchived?: boolean; originCwd?: string; cwd?: string }
        recordFiles.set(path, {
          id: entry.name.slice(0, -5),
          title: record.title ?? '',
          focusedAt: typeof record.lastFocusedAt === 'number' ? record.lastFocusedAt : null,
          isArchived: record.isArchived === true,
          project: realProject(record.originCwd ?? '') || realProject(record.cwd ?? ''),
          mtime: entry.mtimeMs,
        })
      } catch {
        // Being written: read again next time.
      }
    }
  }
  records.clear()
  for (const file of recordFiles.values()) {
    const other = records.get(file.id)
    if (!other || isNewerRecord(file, other)) records.set(file.id, file)
  }
  const own = records.get(host)
  if (own) setOwnRecord(own)
}

/** Whether the person opened any chat but this one in (from, to]: by the app's records of the local chats. */
const isOtherOpenedBetween = (id: string, from: number, to: number) =>
  [...records].some(([other, r]) => other !== id && r.focusedAt !== null && r.focusedAt > from && r.focusedAt <= to)

const hundredths = (n: number) => Math.round(n * 100) / 100

/**
 * What an opened beat shows, for PulseWise Go on a phone: when it began and ended, its count, and its parts with theirs
 * (its sub-tasks, else its jobs or their steps). Times are the moments themselves, so nothing here changes by itself.
 */
function beatDetails(m: Model, index: number, now: number) {
  const p = m.points[index]
  if (!p) return {}
  const views = subViews(m, index)
  // One listed part that a job of several steps does: its steps, as the opened beat shows (onlyPartSteps).
  const steps = views.length === 1 ? onlyPartSteps(m, index, now) : null
  const parts = views.length && !steps
    ? views.map(v => {
        const fill = subViewFraction(m, v)
        const isDone = v.s ? isSubDone(v.s) : v.task?.state === 'done'
        return { name: v.name, fill: hundredths(isDone ? 1 : fill), state: isDone ? 'done' : v.task?.state === 'failed' ? 'failed' : fill > 0 || v.task?.state === 'running' ? 'running' : 'pending', count: v.s ? subValue(v.s) : '' }
      })
    : (steps ?? detailSegs(m, `p:${index}`, now))
        .filter(seg => !seg.key.startsWith('c:'))
        .map(seg => ({ name: seg.name, fill: hundredths(seg.fill), state: seg.state, count: '' }))
  return { began: p.started ?? p.seenAt ?? null, ended: p.state === 'done' ? (p.ended ?? null) : null, count: countText(p) ?? '', parts }
}

/** Writes this chat's progress where the other local chats can read it (every 3 s at most, only on change). */
export async function publish($: Api, m: Model, now: number) {
  if (!session || now - lastPublishAt < 3000) return
  const isWorking = (m.actions ?? []).length > 0
  const segs = mainSegs(m, now, isWorking)
  const needsInput = needsPerson(m)
  if (!segs.length && !needsInput && !lastPublished) return
  // A chat that waits for the person is among the busy ones, its list finished or not; one with a list works on while Claude takes the answer in.
  const busy = isBusy(m) || needsInput || (!!m.asked && segs.length > 0)
  // The whole list's time left where Claude estimated it (listLeft), else its running work's.
  const total = busy && !needsInput ? listLeft(m, now) : null
  const left = typeof total === 'number' ? total : null
  const summary = {
    session,
    host,
    project,
    title: chatTitle,
    busy,
    pct: segs.length ? overall(segs) : 100,
    // Rounded to 5 s, so an unchanged estimate does not rewrite the file every time.
    left: left === null ? null : Math.round(left / 5000) * 5000,
    line: needsInput
      ? isAsking(m)
        ? 'Needs your input: Claude asked a question and is waiting for your answer'
        : 'Needs your input: Claude stopped with points still open and is waiting for your reply'
      : busy
        ? (lineItems(m, now, isWorking)[0]?.text ?? '')
        : '',
    needsInput,
    // What it asks and the options, for PulseWise Go: they can be answered from there (readAnswerNote).
    question: questionFor(m),
    // With no list there is nothing to call done: once answered, the chat leaves as a stopped one does, without a word. So
    // does one that asked long enough with points left open.
    isStopped: !busy && (isStoppedByPerson(m) || !!m.isFaded || (!segs.length && m.finishedAt === null)),
    finishedAt: busy ? null : m.finishedAt,
    focusedAt,
    // PulseWise Live presses Nudge only where a chat says it can (readNudgeNote).
    canNudge: hasNudge(m),
    segs: segs.map(seg => ({
      name: seg.name,
      fill: hundredths(seg.fill),
      state: seg.state,
      weight: Math.round(seg.weight / 5000) * 5000,
      ...(seg.key.startsWith('p:') ? beatDetails(m, Number(seg.key.slice(2)), now) : {}),
    })),
  }
  const text = JSON.stringify(summary)
  // Unchanged: write again only as a sign of life (every 30 s) while the chat is not done, so it is not taken as gone.
  if (text === lastPublished && (!busy || now - lastPublishAt < 30_000)) return
  lastPublished = text
  lastPublishAt = now
  try {
    await $.fs.write(`${chatsDir()}/${session}.json`, JSON.stringify({ ...summary, updated: now, askedAt: lastAskedAt }))
  } catch {
    // Nothing published this time; the next change tries again.
  }
  void followPulse($, busy)
}

/** The shared file of seen marks, beside the chats' own files (a dot file, so readChanged leaves it out). */
const seenFile = () => `${chatsDir()}/.seen.json`

/** The shared seen marks: which finished chats the person saw in a panel, for which finish, and when. */
async function readSeen($: Api) {
  try {
    const stat = await $.fs.stat(seenFile())
    if (stat.mtimeMs === seenFileMtime) return
    seenFileMtime = stat.mtimeMs
    const marks = JSON.parse(await $.fs.read(seenFile())) as Record<string, { finished?: number; at?: number }>
    for (const [id, mark] of Object.entries(marks)) {
      if (typeof mark.finished !== 'number' || typeof mark.at !== 'number') continue
      const mine = seenDone.get(id)
      // The earliest look at the same finish counts; a newer finish replaces an older one.
      if (!mine || mark.finished > mine.finished || (mark.finished === mine.finished && mark.at < mine.at)) seenDone.set(id, { finished: mark.finished, at: mark.at })
    }
  } catch {
    // No marks yet, or a file being written: read again next time.
  }
}

/** Writes the seen marks back (merged with what others wrote first), dropping marks too old to matter. */
export async function writeSeen($: Api, now: number) {
  isSeenDirty = false
  seenFileMtime = 0
  await readSeen($)
  const marks: Record<string, { finished: number; at: number }> = {}
  for (const [id, mark] of seenDone) if (now - mark.at < 2 * UNSEEN_CAP_MS) marks[id] = mark
  try {
    await $.fs.write(seenFile(), JSON.stringify(marks))
  } catch {
    isSeenDirty = true
  }
}

/**
 * The other local chats whose files changed since the last read, parsed (null when the folder could not be read), with
 * the shared seen marks read fresh for applySideChats. Every local chat on this computer, whatever its project: a chat
 * in another project carries its folder's name (`place`). Remote and cloud chats write no file here.
 */
export async function fetchSideChats($: Api): Promise<SideChat[] | null> {
  if (!home) return null
  const read = await readChanged<SideChat & { project?: string }>($, chatsDir(), seenChatMtime)
  if (!read) return null
  const fresh: SideChat[] = read
    .filter(d => typeof d.session === 'string' && d.session !== session)
    .map(d => ({ session: d.session, title: d.title || records.get(d.host ?? '')?.title || 'Other chat', place: placeOf(d.project ?? ''), pct: d.pct, busy: d.busy, line: d.line, updated: d.updated, segs: d.segs ?? [], finishedAt: d.finishedAt ?? null, focusedAt: d.focusedAt ?? null, needsInput: !!d.needsInput, isStopped: !!d.isStopped, host: d.host ?? '', left: typeof d.left === 'number' && d.left > 0 ? d.left : null }))
  await readSeen($)
  return fresh
}

/** The folder's name for another chat's row; none for one in this chat's own project, or in a folder that is no project. */
const placeOf = (path: string) => (isSameFolder(path, project) ? '' : folderName(realProject(path)))

/** The other chats read (fetchSideChats), merged into the model's list, and the ones no longer worth showing taken off. */
export function applySideChats(m: Model, fresh: SideChat[] | null, now: number): boolean {
  if (!fresh) return false
  const kept = new Map(m.side.map(chat => [chat.session, chat]))
  let changed = fresh.length > 0
  for (const chat of fresh) kept.set(chat.session, { ...chat, listedAt: kept.get(chat.session)?.listedAt ?? now })
  // A chat that is not working and never finished anything (idle since it started) is not shown, nor one archived, nor
  // one with nothing in it: no point open, no work running and no question waiting (an empty pulse, or a finished one). One that ended with
  // points left open (stopped) leaves once the person opened it after it ended, or was on it when it ended (they
  // opened no other chat between opening it and its end), by the app's records of the local chats; or a little after
  // they saw it in the panel of any chat; unseen and unopened, after a long cap. One that stopped writing while busy
  // leaves after 2 minutes.
  for (const [id, chat] of kept) {
    const record = records.get(chat.host ?? '')
    if (record?.title && chat.title !== record.title) {
      chat.title = record.title
      changed = true
    }
    const isIdle = !chat.busy && chat.finishedAt == null
    const isEmpty = !(chat.busy && chat.needsInput) && !chat.segs.some(seg => seg.state === 'running' || seg.state === 'pending')
    const finished = chat.finishedAt ?? chat.updated
    const opened = Math.max(chat.focusedAt ?? 0, record?.focusedAt ?? 0)
    const isOpenedSince = !chat.busy && opened > finished
    const isWatched = !chat.busy && !!record && opened > 0 && !isOtherOpenedBetween(chat.host ?? '', opened, finished)
    const seen = seenDone.get(id)
    const isSeen = !chat.busy && seen !== undefined && seen.finished === finished && now - seen.at > SEEN_GRACE_MS
    const isStale = chat.busy ? now - chat.updated > 120_000 : now - finished > UNSEEN_CAP_MS
    if (isIdle || isEmpty || record?.isArchived || isOpenedSince || isWatched || isSeen || isStale) {
      kept.delete(id)
      changed = true
    }
  }
  // Each chat keeps the spot it took when it was first listed, oldest on top, so the rows never swap on an update.
  if (changed) m.side = [...kept.values()].sort((a, b) => (a.listedAt ?? 0) - (b.listedAt ?? 0) || a.session.localeCompare(b.session))
  return changed
}

/**
 * Opens another chat in the app, through the app's own link for a chat (claude://code/continue?session=local_…), the
 * way the system opens any link: macOS, then Windows, then Linux.
 */
export async function openChat($: Api, host: string) {
  if (!/^local_[A-Za-z0-9-]{1,64}$/.test(host)) return
  const url = `claude://code/continue?session=${host}&source=desktop_action`
  for (const argv of [['/usr/bin/open', url], ['rundll32', 'url.dll,FileProtocolHandler', url], ['xdg-open', url]]) {
    try {
      if ((await $.process.run(argv)).exitCode === 0) return
    } catch {
      // Not this system's opener: try the next.
    }
  }
}
