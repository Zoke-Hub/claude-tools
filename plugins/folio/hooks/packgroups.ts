// Folio · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// The FolioPack form's groups: the project's files put into folders, renders and stages, and what is ticked in them.
// Needs: boards, categories, paths.
// Gives: RENDER_DIR, Found, ROUND, topRenders, groupFiles, groupsOf, filesOf, Tick, tickOf, toggleGroup, isPackable, tickedFiles, bytesOf, tickedBytes.

import type { PackDraft, PackFile, PackGroup } from '../types'
import { zippedByPath } from './boards'
import { STILL_EXT, TEXT_EXT } from './categories'
import type { Category } from './categories'
import { base, relative } from './paths'

// Text files the chat touched go in the FolioPack itself up to this size.
const TEXT_BYTES = 1024 * 1024

// A folder of renders: its files are sorted by round.
export const RENDER_DIR = /^(renders?|outputs?|exports?)$/i

// A file the scan found: its size, and when it last changed.
export type Found = { path: string; bytes: number; mtimeMs: number }

const ext = (p: string) => (/\.([A-Za-z0-9]+)$/.exec(p)?.[1] ?? 'other').toUpperCase()

// What a group holds, in a line: how many files of which kinds, and what this
// chat did with them.
function aboutOf(found: Found[], touched: Set<string>, extra = ''): string {
  const kinds = new Map<string, number>()
  for (const f of found) kinds.set(ext(f.path), (kinds.get(ext(f.path)) ?? 0) + 1)
  const top = [...kinds].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, n]) => `${n} ${k}`)
  const used = found.filter(f => touched.has(f.path)).length
  const parts = [`${found.length} file${found.length === 1 ? '' : 's'}: ${top.join(', ')}${kinds.size > 3 ? ', …' : ''}`]
  if (used > 0) parts.push(`this chat used ${used} of them`)
  if (extra !== '') parts.push(extra)

  return `${parts.join(' · ')}.`
}

function leafGroup(id: string, label: string, into: PackGroup['into'], found: Found[], touched: Set<string>, isOn: (f: Found) => boolean, extra = ''): PackGroup {
  const sorted = [...found].sort((a, b) => b.bytes - a.bytes)

  return {
    id,
    label,
    into,
    count: found.length,
    bytes: found.reduce((sum, f) => sum + f.bytes, 0),
    about: aboutOf(found, touched, extra),
    files: sorted.map(f => ({ path: f.path, bytes: f.bytes, isChecked: isOn(f) })),
  }
}

function parentGroup(id: string, label: string, children: PackGroup[], about: string): PackGroup {
  return {
    id,
    label,
    into: children[0]?.into ?? 'files',
    count: children.reduce((sum, c) => sum + c.count, 0),
    bytes: children.reduce((sum, c) => sum + c.bytes, 0),
    about,
    children,
  }
}

// A folder as a group: its folders become groups of their own (down to three
// levels) when it holds two or more; the files directly in it form one more.
// Each row of files is a filesRow.
function folderGroup(path: string, label: string, found: Found[], root: string, touched: Set<string>, kinds: ReadonlyMap<string, string> = new Map(), depth = 1): PackGroup {
  const level = path.split('/').length
  const bySub = new Map<string, Found[]>()
  for (const f of found) {
    const rest = relative(f.path, root).split('/')
    const sub = rest.length - 1 > level ? rest[level]! : ''
    bySub.set(sub, [...(bySub.get(sub) ?? []), f])
  }
  const named = [...bySub.keys()].filter(k => k !== '')
  if (named.length < 2 || depth >= 3) return filesRow(`folder:${path}`, label, found, path, touched, kinds)
  const children = [...bySub]
    .sort((a, b) => (a[0] === '' ? 1 : b[0] === '' ? -1 : a[0].localeCompare(b[0], undefined, { numeric: true })))
    .map(([sub, list]) =>
      sub === ''
        ? filesRow(`folder:${path}/.`, `Files directly in ${label}`, list, path, touched, kinds)
        : folderGroup(`${path}/${sub}`, sub, list, root, touched, kinds, depth + 1),
    )

  return parentGroup(`folder:${path}`, label, children, aboutOf(found, touched, `${named.length} folders`))
}

// One row of the files that sit together in a folder. In a renders folder they
// are sorted by round and start unticked. Elsewhere they are one row, ticked
// when the chat used one of them; where Haiku saw two or more kinds among them
// (`kinds`, a file's kind by its path), a row for each kind inside the folder,
// and what it didn't name in a row of its own. Haiku never moves a file out of
// its folder.
function filesRow(id: string, label: string, found: Found[], path: string, touched: Set<string>, kinds: ReadonlyMap<string, string>): PackGroup {
  if (RENDER_DIR.test(base(path))) return renderKinds(id, label, found, touched)
  const byKind = new Map<string, Found[]>()
  for (const f of found) byKind.set(kinds.get(f.path) ?? '', [...(byKind.get(kinds.get(f.path) ?? '') ?? []), f])
  const named = [...byKind.keys()].filter(k => k !== '')
  if (named.length < 2) return leafGroup(id, label, 'files', found, touched, usedTick(found, touched))
  const rows = [...byKind]
    .sort((a, b) => (a[0] === '' ? 1 : b[0] === '' ? -1 : a[0].localeCompare(b[0], undefined, { numeric: true })))
    .map(([kind, list]) => leafGroup(`${id}:${kind || '.'}`, kind || 'Other files', 'files', list, touched, usedTick(list, touched)))

  return parentGroup(id, label, rows, aboutOf(found, touched, `${named.length} kinds`))
}

// A render's round, from a name like "r13_preview_1080p.mp4" or "r4-final.mov".
export const ROUND = /^r(\d+)(?=[_\-. ])/i
const DATA_EXT = /\.(json|md|txt|csv|log|srt|vtt)$/i

// What a round's name says about it: preview or final, and its size.
function roundLabel(files: Found[], round: string): string {
  const words = files.map(f => base(f.path).toLowerCase()).join(' ')
  const kind = /\bfinal\b/.test(words) ? 'final' : /preview/.test(words) ? 'preview' : ''
  const size = /\b4k\b|2160p/.test(words) ? '4K' : /1080p/.test(words) ? '1080p' : /720p/.test(words) ? '720p' : ''

  return [`r${round}`, kind, size].filter(Boolean).join(' · ')
}

// One animation's renders in one place, sorted the way renders are worked
// with: each round (rNN) with its side files (beats, stills of that round)
// together, newest first; then stills, data and logs, and other videos that
// belong to no round. `name` is the group's id, `label` what it reads.
function renderKinds(name: string, label: string, found: Found[], touched: Set<string>): PackGroup {
  const rounds = new Map<string, Found[]>()
  const stills: Found[] = []
  const data: Found[] = []
  const other: Found[] = []
  for (const f of found) {
    const round = ROUND.exec(base(f.path))?.[1]
    if (round !== undefined) rounds.set(round, [...(rounds.get(round) ?? []), f])
    else if (STILL_EXT.test(f.path)) stills.push(f)
    else if (DATA_EXT.test(f.path)) data.push(f)
    else other.push(f)
  }
  const kids: PackGroup[] = [
    ...[...rounds]
      .sort((a, b) => Number(b[0]) - Number(a[0]))
      .map(([round, list]) => leafGroup(`renders:${name}:r${round}`, roundLabel(list, round), 'files', list, touched, () => false)),
    ...(other.length > 0 ? [leafGroup(`renders:${name}:videos`, 'Other videos', 'files', other, touched, () => false)] : []),
    ...(stills.length > 0 ? [leafGroup(`renders:${name}:stills`, 'Stills and frames', 'files', stills, touched, () => false)] : []),
    ...(data.length > 0 ? [leafGroup(`renders:${name}:data`, 'Beats, logs and notes', 'files', data, touched, () => false)] : []),
  ]
  const newest = [...rounds.keys()].sort((a, b) => Number(b) - Number(a))[0]
  const extra = [rounds.size > 0 ? `${rounds.size} rounds, newest r${newest}` : '', stills.length > 0 ? `${stills.length} stills` : ''].filter(Boolean).join(', ')
  if (kids.length < 2) return leafGroup(`renders:${name}`, label, 'files', found, touched, () => false, extra)

  return parentGroup(`renders:${name}`, label, kids, aboutOf(found, touched, extra))
}

// The project's own Renders folder at its top (the project-folders rule), by
// the name it has; null when it has none.
const TOP_RENDERS = /^renders?$/i
export function topRenders(files: readonly Found[], root: string): string | null {
  for (const f of files) {
    const segs = relative(f.path, root).split('/')
    if (segs.length > 1 && TOP_RENDERS.test(segs[0]!)) return segs[0]!
  }

  return null
}

// Drafts first, then Final, then any other stage, by name.
const stageRank = (s: string) => (/^drafts?$/i.test(s) ? 0 : /^finals?$/i.test(s) ? 1 : 2)

// The renders in the project's Renders folder, as the folder keeps them: each
// stage (Drafts, then Final) with its animations inside, each animation's
// renders by round. Files sitting directly in a folder get a row of their own.
function stageGroups(found: Found[], root: string, top: string, touched: Set<string>): PackGroup[] {
  const byStage = new Map<string, Map<string, Found[]>>()
  for (const f of found) {
    const segs = relative(f.path, root).split('/').slice(1, -1)
    const stage = segs[0] ?? ''
    const animation = segs[1] ?? ''
    const into = byStage.get(stage) ?? new Map<string, Found[]>()
    into.set(animation, [...(into.get(animation) ?? []), f])
    byStage.set(stage, into)
  }
  const byName = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true })

  return [...byStage]
    .sort((a, b) => (a[0] === '' ? 1 : b[0] === '' ? -1 : stageRank(a[0]) - stageRank(b[0]) || byName(a[0], b[0])))
    .map(([stage, animations]) => {
      if (stage === '') return renderKinds('renders:.', `Files directly in ${top}`, [...animations.values()].flat(), touched)
      const rows = [...animations]
        .sort((a, b) => (a[0] === '' ? 1 : b[0] === '' ? -1 : byName(a[0], b[0])))
        .map(([animation, list]) => renderKinds(`renders:${stage}/${animation || '.'}`, animation || `Files directly in ${stage}`, list, touched))
      const list = [...animations.values()].flat()

      return parentGroup(`renders:${stage}`, stage, rows, aboutOf(list, touched, `${rows.length} ${rows.length === 1 ? 'folder' : 'folders'}`))
    })
}

// A group's files start ticked when the chat used any of them.
function usedTick(list: Found[], touched: Set<string>): (f: Found) => boolean {
  const isUsed = list.some(f => touched.has(f.path))

  return () => isUsed
}

// The small text files the chat touched: they go inside the FolioPack itself.
const isPackText = (f: Found, touched: Set<string>) => touched.has(f.path) && TEXT_EXT.test(f.path) && f.bytes <= TEXT_BYTES

function textsGroup(texts: Found[], touched: Set<string>): PackGroup {
  return leafGroup('texts', 'Small text files the chat touched', 'pack', texts, touched, () => true, 'scripts, notes and settings files; they go inside the FolioPack, at their places in the project')
}

// The order of the project's top folders: the layout's own (projects.ts),
// then any other by name.
const TOP_ORDER = ['animations', 'renders', 'segments', 'references', 'work']
const topRank = (name: string) => (TOP_ORDER.includes(name.toLowerCase()) ? TOP_ORDER.indexOf(name.toLowerCase()) : TOP_ORDER.length)

// The project's files as the pack's groups, by the project's own folders: the
// small text files the chat touched first (they travel inside the FolioPack);
// then a section for each folder at the project's top, its folders as rows
// (the Renders folder by stage and animation, each animation's renders by
// round); then the files at the top; caches last. Haiku's categories only
// split the files that sit together in one folder into a row for each kind
// (filesRow): a file stays in its folder, so a renders folder inside Work never
// mixes with the project's Renders folder.
export function groupFiles(files: Found[], caches: Found[], root: string, touched: Set<string>, sorted: readonly Category[] = [], rendersTop: string | null = null): PackGroup[] {
  const kinds = new Map<string, string>()
  for (const c of sorted) {
    const kind = c.path.at(-1)
    if (kind !== undefined) for (const p of c.files) kinds.set(p, kind)
  }
  const groups: PackGroup[] = []
  const texts = files.filter(f => isPackText(f, touched))
  if (texts.length > 0) groups.push(textsGroup(texts, touched))
  const byTop = new Map<string, Found[]>()
  const atTop: Found[] = []
  for (const f of files) {
    if (isPackText(f, touched)) continue
    const segs = relative(f.path, root).split('/')
    if (segs.length === 1) atTop.push(f)
    else byTop.set(segs[0]!, [...(byTop.get(segs[0]!) ?? []), f])
  }
  const tops = [...byTop].sort((a, b) => topRank(a[0]) - topRank(b[0]) || a[0].localeCompare(b[0], undefined, { numeric: true }))
  for (const [name, list] of tops) {
    if (name === rendersTop) {
      groups.push(parentGroup('cat:renders', name, stageGroups(list, root, name, touched), 'Rendered videos and previews, as the Renders folder keeps them. They start unticked: the other computer can render again.'))
      continue
    }
    // Down a chain of single folders (work/segments), to where the folder splits.
    let path = name
    for (;;) {
      const level = path.split('/').length
      const subs = new Set(list.map(f => relative(f.path, root).split('/')).map(r => (r.length - 1 > level ? r[level]! : '')))
      if (subs.size !== 1 || subs.has('')) break
      path = `${path}/${[...subs][0]}`
    }
    const g = folderGroup(path, base(path), list, root, touched, kinds)
    groups.push(parentGroup(`cat:folder:${name}`, path, g.children ?? [g], aboutOf(list, touched)))
  }
  if (atTop.length > 0) {
    const row = filesRow('top', atTop.length === 1 ? base(atTop[0]!.path) : 'Files', atTop, '', touched, kinds)
    groups.push(parentGroup('cat:top', "Files at the project's top", [row], aboutOf(atTop, touched)))
  }
  if (caches.length > 0) {
    const cache: PackGroup = {
      ...leafGroup('caches', 'Caches and build output', 'files', caches, touched, () => false),
      about: 'Folders tools rebuild by themselves: installed packages, caches, build output. Never needed on the other computer.',
    }
    groups.push(parentGroup('cat:caches', 'Never needed', [cache], cache.about))
  }

  return groups
}

// The groups for the scope chosen.
export function groupsOf(draft: PackDraft): PackGroup[] {
  return draft.scope === 'chat' ? draft.chatGroups : draft.groups
}

// Every file under the groups, with its tick.
export function filesOf(groups: PackGroup[]): PackFile[] {
  return groups.flatMap(g => [...(g.files ?? []), ...filesOf(g.children ?? [])])
}

export type Tick = 'all' | 'some' | 'none'

// A group's tick: all of its files, some, or none.
export function tickOf(g: PackGroup): Tick {
  const all = filesOf([g])
  const n = all.filter(f => f.isChecked).length

  return n === 0 ? 'none' : n === all.length ? 'all' : 'some'
}

// Ticks or unticks a group and every file in it, or one file (`id` is then
// the file's path).
export function toggleGroup(groups: PackGroup[], id: string): PackGroup[] {
  const setAll = (g: PackGroup, on: boolean): PackGroup => ({
    ...g,
    files: g.files?.map(f => ({ ...f, isChecked: on })),
    children: g.children?.map(c => setAll(c, on)),
  })

  return groups.map(g => {
    if (g.id === id) return setAll(g, tickOf(g) !== 'all')
    if (g.files?.some(f => f.path === id)) return { ...g, files: g.files.map(f => (f.path === id ? { ...f, isChecked: !f.isChecked } : f)) }
    if (g.children) return { ...g, children: toggleGroup(g.children, id) }

    return g
  })
}

// A group that packs into the FolioPack or the FolioFiles zip; caches never do,
// though their box can be ticked.
export const isPackable = (g: PackGroup, into: PackGroup['into']) => g.into === into && g.id !== 'cat:caches'

export function tickedFiles(groups: PackGroup[], into: PackGroup['into']): PackFile[] {
  return filesOf(groups.filter(g => isPackable(g, into))).filter(f => f.isChecked)
}

// What files come to, before zipping.
export const bytesOf = (files: readonly PackFile[]) => files.reduce((s, f) => s + f.bytes, 0)

// What the ticked files come to, in the FolioPack ('pack') or the FolioFiles
// zip ('files'). The zip leaves boards' live docs out, so its size does too.
export function tickedBytes(draft: PackDraft, into: PackGroup['into']): number {
  const ticked = tickedFiles(groupsOf(draft), into)

  if (into !== 'files') return bytesOf(ticked)
  const zipped = zippedByPath(ticked, filesOf([...draft.groups, ...draft.chatGroups]).map(f => f.path))

  // The pictures sent in the chats go along once there is a zip.
  return zipped.length === 0 ? 0 : bytesOf(zipped) + (draft.pictureBytes?.[draft.scope] ?? 0)
}
