// Folio · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// FolioPack's box in the panel: shut, looking through the project, and the form with its folders, ticks and Pack up.
// Needs: bars, clock, colors, debug, pack, packgroups, packnames, panelparts, panelscan, paths, pictures, record, storefiles.
// Gives: packSection.

import { atom, update } from 'claude-code'
import type { ClientProps, ElementConstructor, EngineInterface, RenderChildren } from 'claude-code'

import type { PackDraft, PackGroup, PackStatus, PickerView, ScanSteps } from '../types'
import { drawProgress } from './bars'
import { elapsedText } from './clock'
import { DIM, TICK } from './colors'
import { errorText } from './debug'
import { alwaysLines, bytesText, isPackBusy, lastMade, packUp, privateLine, privateList } from './pack'
import { filesOf, groupsOf, tickedBytes, tickOf, toggleGroup } from './packgroups'
import type { Tick } from './packgroups'
import { filesName, folderState, namesNow, nextNumber, packFolder, packName, packTitle, projectFolderText, writeSaveTo } from './packnames'
import { arrow, choice, edgeOf } from './panelparts'
import { formNow, isScanRunning, LOADING_AFTER_MS, rescan, scan, scanShare, scanStepsNow, setClockless, setForm, stepLines, stepTime, stopScan } from './panelscan'
import { base } from './paths'
import { checkboxSvg, drawsOf, FULL, ROOM, STEP_ICONS, WARN, ZIP_ICON } from './pictures'
import { whenText } from './record'
import { homeDir } from './storefiles'

const open = atom({ plugin: 'folio', key: 'open' } as const, [])
const packed = atom({ plugin: 'folio', key: 'packed' } as const, null)

// How many folders or files of a FolioPack group show per page.
const PACK_PAGE = 10

// Text zips to about a third of its size (a 4.2 MB pack zipped to 1.2 MB).
const ZIP_SHARE = 0.3

// The layer a gliding line is drawn in: wider than any line, so the line
// keeps its whole width and the box around it cuts it to the room.
const GLIDE_LAYER = 1000
// Under Saves to, before the default folder's path.
const DEFAULT_LABEL = 'Default path: '

// FolioPack: everything this project's work needs, packed for another chat on
// any computer. Its box sits at the bottom of the panel with its button at the
// right; opened, the pack grows upward above it and the button gives way to
// Pack up and Close. Close keeps every choice made in it.
export async function packSection(
  $: EngineInterface,
  elements: ReturnType<EngineInterface['ui']['resolve']>,
  draws: ReturnType<typeof drawsOf>,
  // The region element, where the surface draws regions (drawPanelBody's).
  Client: ElementConstructor<ClientProps> | null,
  v: PickerView,
  status: PackStatus,
  // Pack up's state: packing, done, or not pressed since the panel opened.
  packedState: 'packing' | 'done' | null,
  draft: PackDraft | null,
  opened: Set<string>,
  toggle: (name: string) => () => void,
  pager: (name: string, total: number, first: number, page: number) => { start: number; end: number; controls: RenderChildren },
  isPinned: boolean,
  // The box's inside width, in cells: the room a gliding line shows.
  room: number,
) {
  const { Box, Button, Text } = elements
  const edge = edgeOf(elements, draws)
  // After the last box, 16 under it; pinned, right under the rule.
  const above = isPinned ? undefined : ('md' as const)
  // Pictures where the surface draws them (the `in` only tells the type
  // checker the element is there: every surface's table has it).
  const Svg = draws.pictures && 'Svg' in elements ? elements.Svg : null
  const isOpen = opened.has('pack')
  const openPack = async () => {
    toggle('pack')()
    if (draft === null && !isScanRunning()) await scan($)
  }
  // Close stops a scan still looking through the project.
  const closePack = () => {
    stopScan()
    toggle('pack')()
  }
  const patch = (fn: (d: PackDraft) => PackDraft) => {
    const form = formNow()
    if (form !== null) void setForm($, fn(form))
  }
  // Saves to, kept for every chat; whether its folder can be reached now is
  // checked each time the open form is drawn.
  const setSaveTo = (saveTo: string) => {
    patch(d => ({ ...d, saveTo }))
    void writeSaveTo($, saveTo).catch(() => {})
  }
  const saveTo = draft?.saveTo ?? ''
  const home = await homeDir($)
  const fallback = draft?.defaultFolder ?? `${home}/FolioPacks`
  const folder = isOpen && draft !== null ? packFolder(saveTo, home, fallback) : ''
  // The default Work/Folio may not be there yet: it is made inside the project.
  const reach = folder === '' ? 'ready' : await folderState($, folder, saveTo === '' ? draft?.root : undefined)
  const shownDefault = projectFolderText(fallback, draft?.root ?? '', home)
  const line = (left: RenderChildren, right?: string) => (
    <Box flexDirection="row" justifyContent="space-between" alignItems="flex-start" gap="sm">
      <Box flexShrink={1}>{left}</Box>
      {right !== undefined && (
        <Text size="footnote" dimColor tabular>
          {right}
        </Text>
      )}
    </Box>
  )

  // A look that takes a while: what it is doing, the time since it started and
  // a bar, then its steps, each with its time. The times count up in the app
  // on their own; where the surface has no such region, the scan draws the
  // panel again each second while it looks.
  const loadingBox = (steps: ScanSteps, now: number) => {
    setClockless(Client === null)
    const clock = (since: number, size: 'footnote' | 'caption', key: string) =>
      Client !== null ? (
        <Box width={6} flexShrink={0} flexDirection="row" justifyContent="flex-end">
          <Client key={key} module="./clock.tsx" props={{ since, size }} />
        </Box>
      ) : (
        <Text size={size} dimColor tabular>
          {elapsedText(now - since)}
        </Text>
      )
    const MARK = { done: '✓', running: '›', waiting: '·' }

    return (
      <Box flexDirection="column" borderStyle="round" borderDimColor paddingX="md" paddingY="sm" marginTop={above}>
        {edge(
          <Box flexDirection="row" justifyContent="space-between" alignItems="center" gap="sm">
            <Text size="footnote" wrap="truncate-end">
              Looking through the project
            </Text>
            <Box flexDirection="row" alignItems="center" gap="md" flexShrink={0}>
              {clock(steps.startedAt, 'footnote', 'pack-loading-clock')}
              <Button key="pack-close" label="Close" onPress={closePack} />
            </Box>
          </Box>,
          <Box key="pack-loading-bar" flexDirection="column">{drawProgress(elements, Svg !== null, scanShare(steps), room, { fill: FULL, track: ROOM })}</Box>,
          ...stepLines(steps).map(s => (
            <Box key={`pack-step-${s.key}`} flexDirection="row" alignItems="center" gap="sm">
              {Svg !== null ? (
                <Box height={1} flexDirection="row" alignItems="center" flexShrink={0}>
                  <Svg source={STEP_ICONS[s.state]} alt={s.state} width={14} height={14} />
                </Box>
              ) : (
                <Text size="caption" dimColor>
                  {MARK[s.state]}
                </Text>
              )}
              <Box flexGrow={1} flexShrink={1} minWidth={0}>
                <Text size="caption" color={s.state === 'waiting' ? DIM : undefined} dimColor={s.state === 'done'} wrap="truncate-end">
                  {s.text}
                </Text>
              </Box>
              {s.ms !== undefined && (
                <Text size="caption" dimColor tabular>
                  {stepTime(s.ms)}
                </Text>
              )}
              {s.since !== undefined && clock(s.since, 'caption', `pack-step-clock-${s.key}`)}
            </Box>
          )),
        )}
      </Box>
    )
  }

  // Open with no form: scanning, failed, or not started yet (the mod reloaded).
  // A failed scan waits for Look again.
  if (isOpen && draft === null) {
    if (!isScanRunning() && status?.phase !== 'failed') void scan($)
    const isFailed = status?.phase === 'failed'
    const now = await $.clock.now()
    const steps = isFailed ? null : scanStepsNow()
    if (steps !== null && now - steps.startedAt >= LOADING_AFTER_MS) return loadingBox(steps, now)

    return (
      <Box flexDirection="row" justifyContent="space-between" alignItems="center" gap="sm" borderStyle="round" borderDimColor paddingX="md" paddingY="sm" marginTop={above}>
        {edge(
          <Text size="footnote" dimColor>
            {isFailed ? `FolioPack couldn't look through the project: ${status.error}` : 'Looking through the project…'}
          </Text>,
        )}
        <Box flexDirection="row" gap="xs">
          {isFailed && <Button key="pack-rescan" label="Look again" onPress={() => void scan($)} />}
          <Button key="pack-close" label="Close" onPress={closePack} />
        </Box>
      </Box>
    )
  }
  // Shut: one line and its button, in a box after the last one, or pinned
  // without a box, on the boxes' text edges.
  if (!isOpen || draft === null) {
    return (
      <Box flexDirection="row" justifyContent="space-between" alignItems="center" gap="sm" paddingX="md" paddingY="sm" marginTop={above} borderStyle={isPinned ? undefined : 'round'} borderDimColor={!isPinned}>
        {edge(
          <Text size="footnote" dimColor>
            Pack this chat or the whole project for another computer
          </Text>,
        )}
        <Button key="folio-pack" label="FolioPack" onPress={() => void openPack()} />
      </Box>
    )
  }

  const name = packTitle(draft)
  const filesSize = tickedBytes(draft, 'files')
  const always = alwaysLines(v, draft)
  const priv = privateLine(v)
  const groups = groupsOf(draft)
  const key = draft.scope === 'chat' ? 'chatGroups' : 'groups'
  const flip = (id: string) => () => patch(d => ({ ...d, [key]: toggleGroup(d[key], id) }))
  // A checkbox ticks only from the box itself: the box is drawn, and a clear
  // button sits over it to take the press.
  // `name` says what the box ticks, for a reader that can't see it.
  const glyph = (tick: Tick, id: string, onPress: () => void, name: string) => (
    <Box position="relative" flexShrink={0}>
      {Svg !== null ? (
        <Svg source={checkboxSvg(tick)} alt={`${tick === 'all' ? 'ticked' : tick === 'some' ? 'partly ticked' : 'not ticked'}${name ? `: ${name}` : ''}`} width={14} height={14} />
      ) : (
        <Text color={tick === 'none' ? undefined : TICK}>{tick === 'all' ? '☑' : tick === 'some' ? '⊟' : '☐'}</Text>
      )}
      <Box position="absolute" top={0} left={0}>
        <Button key={`box-${id}`} plain label="  " onPress={onPress} />
      </Box>
    </Box>
  )
  // The rows open one at a time: opening one shuts every other open row but
  // the ones it sits in, and shutting one shuts what is open inside it.
  const parentOf = new Map<string, string>()
  const noteParents = (gs: PackGroup[], parent?: string) =>
    gs.forEach(g => {
      if (parent !== undefined) parentOf.set(g.id, parent)
      noteParents(g.children ?? [], g.id)
    })
  noteParents(groups)
  const pathOf = (id: string): string[] => (parentOf.has(id) ? [...pathOf(parentOf.get(id)!), id] : [id])
  const isRow = (x: string) => x.startsWith('pack:') && x !== 'pack:always' && x !== 'pack:context' && !/:(folders|files):\+\d+$/.test(x)
  const openRow = (id: string) => () =>
    void update($, open, list => {
      const name = `pack:${id}`
      if (list.includes(name)) return list.filter(x => !(isRow(x) && pathOf(x.slice(5)).includes(id)))
      const keep = new Set(pathOf(id).map(x => `pack:${x}`))

      return [...list.filter(x => !isRow(x) || keep.has(x)), name]
    })
  // One row: its box (or tick), its name (pressing it opens what it holds),
  // and its size on the right. Only the box ticks.
  const row = (lead: RenderChildren, id: string, label: string, right: string | undefined, canOpen: boolean) =>
    line(
      <Box flexDirection="row" gap="xs" alignItems="center">
        {lead}
        {canOpen ? (
          <Button key={`name-${id}`} plain label={`${label}  ${arrow(opened.has(`pack:${id}`))}`} onPress={openRow(id)} />
        ) : (
          <Text size="footnote">{label}</Text>
        )}
      </Box>,
      right,
    )
  const about = (text: string) => (
    <Text size="footnote" dimColor>
      {text}
    </Text>
  )
  // A group's folders, a page at a time.
  const childFolders = (g: PackGroup, depth: number): RenderChildren => {
    const children = g.children ?? []
    const page = pager(`pack:${g.id}:folders`, children.length, PACK_PAGE, PACK_PAGE)

    return [...children.slice(page.start, page.end).map(c => node(c, depth)), page.controls]
  }
  // A group and, opened, what it is and what it holds: its folders, or its
  // files, each ticked on its own.
  const node = (g: PackGroup, depth: number): RenderChildren => {
    const isOpen = opened.has(`pack:${g.id}`)
    const files = g.files ?? []
    // Its files, a page at a time.
    const listed = pager(`pack:${g.id}:files`, files.length, PACK_PAGE, PACK_PAGE)

    return (
      <Box flexDirection="column" paddingLeft={depth > 0 ? 'md' : undefined}>
        {row(glyph(tickOf(g), g.id, flip(g.id), g.label), g.id, `${g.label} · ${g.count}`, g.bytes > 0 ? bytesText(g.bytes) : 'not measured', true)}
        {isOpen && (
          <Box flexDirection="column" paddingLeft="md" gap="xs">
            {about(g.about)}
            {childFolders(g, depth + 1)}
            {files.slice(listed.start, listed.end).map(f =>
              row(
                glyph(f.isChecked ? 'all' : 'none', f.path, flip(f.path), base(f.path)),
                f.path,
                f.path.split('/').slice(-2).join('/'),
                f.bytes > 0 ? bytesText(f.bytes) : undefined,
                false,
              ),
            )}
            {listed.controls}
          </Box>
        )}
      </Box>
    )
  }
  const zip = (file: string, size: string) =>
    line(
      <Box flexDirection="row" gap="xs" alignItems="center">
        {Svg !== null && <Svg source={ZIP_ICON} alt="zip" width={14} height={14} />}
        <Text size="footnote">{file}</Text>
      </Box>,
      size,
    )
  const heading = (left: RenderChildren, right?: string) => (
    <Box flexDirection="row" justifyContent="space-between" alignItems="center" gap="sm">
      {left}
      {right !== undefined && (
        <Text size="caption" dimColor>
          {right}
        </Text>
      )}
    </Box>
  )
  const fileRoots = groups.filter(g => g.into === 'files')
  const packRoots = groups.filter(g => g.into === 'pack')
  // What one root's ticked files come to, for its heading.
  const rootTicked = (g: PackGroup) => filesOf([g]).filter(f => f.isChecked).reduce((s, f) => s + f.bytes, 0)
  // Everything the FolioPack folder holds: the chat's (and on the whole
  // project, the other chats') summaries and originals, and the ticked files.
  const nth = await nextNumber($, folder, name)
  // A pack under way, or just made, keeps the names it was made under.
  const names = (packedState === null ? null : namesNow()) ?? { pack: packName(name, nth), files: filesName(name, nth) }
  const lastPacked = lastMade() ?? draft.lastPacked
  const packBytes = always.reduce((s, l) => s + (l.bytes ?? 0), 0) + tickedBytes(draft, 'pack')

  return (
    <Box flexDirection="column" borderStyle="round" borderDimColor paddingX="md" paddingY="sm" marginTop={above}>
      <Box flexDirection="row" justifyContent="space-between" alignItems="center" gap="sm">
        <Box flexDirection="row" gap="xs">
          <Button key="scope-chat" label="This chat" {...choice(draft.scope === 'chat')} onPress={() => patch(d => ({ ...d, scope: 'chat' }))} />
          <Button key="scope-project" label="Whole project" {...choice(draft.scope === 'project')} onPress={() => patch(d => ({ ...d, scope: 'project' }))} />
        </Box>
        <Box width="40%" flexShrink={0} flexDirection="row" justifyContent="flex-end">
          {draws.input ? (
            <elements.Input key="pack-name" label="Name" placeholder="Project name" value={draft.name} onInput={value => patch(d => ({ ...d, name: value }))} onSubmit={value => patch(d => ({ ...d, name: value }))} />
          ) : (
            <Text>{name}</Text>
          )}
        </Box>
      </Box>
      <Box flexDirection="row" justifyContent="space-between" alignItems="center" gap="sm" marginTop="xs">
        <Text size="caption" dimColor>
          {draft.scope === 'chat'
            ? `This chat and the files it touched, in ${draft.root}`
            : `${draft.isCut === true ? 'The files' : 'Every file'} in ${draft.root}${draft.chats.length > 0 ? `, and ${draft.chats.length} other chat${draft.chats.length === 1 ? '' : 's'} Folio kept there` : ''}`}
        </Text>
        <Button key="pack-rescan" plain dimColor label="Look again" onPress={() => void rescan($)} />
      </Box>
      {draft.isCut === true && (
        <Text size="caption" color={WARN}>
          This project is too big to list whole, so some of its files are missing here.
        </Text>
      )}
      <Box flexDirection="column" gap="xs" marginTop="lg">
        {heading(
          <Box flexDirection="row" gap="xs" alignItems="center">
            <Text size="footnote" weight="medium">
              Always in the FolioPack · {always.length + packRoots.length} · {bytesText(packBytes)}
            </Text>
            <Button key="open-always" plain dimColor label={arrow(opened.has('pack:always'))} onPress={toggle('pack:always')} />
          </Box>,
        )}
        {opened.has('pack:always') && (
          <Box flexDirection="column" gap="xs" paddingLeft="sm">
            {always.map(l => (
              <Box flexDirection="column">
                {row(
                  <Text color={TICK} size="footnote">
                    ✓
                  </Text>,
                  `always-${l.id}`,
                  l.text,
                  l.bytes !== undefined ? bytesText(l.bytes) : undefined,
                  true,
                )}
                {opened.has(`pack:always-${l.id}`) && (
                  <Box flexDirection="column" paddingLeft="lg">
                    {l.about.map(a => about(a))}
                  </Box>
                )}
              </Box>
            ))}
            {packRoots.map(g => node(g, 0))}
            {draft.rules.length > 0 && about('Your rules this project used often (the rest stay here):')}
            {draft.rules.map(r => (
              <Box flexDirection="column" paddingLeft="md">
                {row(
                  glyph(r.isChecked ? 'all' : 'none', `rule-${r.path}`, () => patch(d => ({ ...d, rules: d.rules.map(x => (x.path === r.path ? { ...x, isChecked: !x.isChecked } : x)) })), r.label),
                  `rule-${r.path}`,
                  `${r.label} · used in ${r.uses} chunks`,
                  undefined,
                  true,
                )}
                {opened.has(`pack:rule-${r.path}`) && <Box paddingLeft="lg">{about(r.about || 'A rule of yours this project followed.')}</Box>}
              </Box>
            ))}
            {priv !== null && (
              <Box flexDirection="column">
                {row(<Text size="footnote">⊘</Text>, 'private', 'Private items left out', undefined, true)}
                {opened.has('pack:private') && (
                  <Box flexDirection="column" paddingLeft="lg">
                    {about(priv)}
                    {privateList().map(item => (
                      <Text size="caption" dimColor>
                        {item}
                      </Text>
                    ))}
                  </Box>
                )}
              </Box>
            )}
          </Box>
        )}
      </Box>
      {fileRoots.length > 0 && (
        <Box flexDirection="column" gap="xs" marginTop="lg">
          {heading(
            <Text size="footnote" weight="medium">
              Big files, packed apart in FolioFiles · tick what to send
            </Text>,
            'size',
          )}
          {fileRoots.map(root => (
            <Box flexDirection="column" gap="xs" marginTop="sm">
              {heading(
                <Box flexDirection="row" gap="xs" alignItems="center">
                  {glyph(tickOf(root), root.id, flip(root.id), root.label)}
                  <Text size="footnote" weight="medium">
                    {root.label}
                  </Text>
                </Box>,
                root.bytes === 0 ? 'not measured' : rootTicked(root) > 0 ? `${bytesText(rootTicked(root))} ticked of ${bytesText(root.bytes)}` : `none ticked of ${bytesText(root.bytes)}`,
              )}
              {/* Its folders sit indented under it, so they read as its own. */}
              {childFolders(root, 1)}
            </Box>
          ))}
        </Box>
      )}
      <Box flexDirection="column" gap="xs" marginTop="lg">
        {/* Any folder, on any drive; a path is typed or pasted (a folder
            dragged in from Finder or Explorer pastes its path). */}
        <Box flexDirection="row" alignItems="flex-end" gap="sm">
          <Box flexGrow={1}>
            {draws.input ? (
              <elements.Input key="pack-save-to" label="Saves to" placeholder="Enter path here" value={saveTo} onInput={setSaveTo} onSubmit={setSaveTo} />
            ) : (
              <Text size="footnote" weight="medium">
                Saves to {saveTo || shownDefault}
              </Text>
            )}
          </Box>
          {saveTo !== '' && <Button key="pack-save-reset" label="Reset" plain dimColor onPress={() => setSaveTo('')} />}
        </Box>
        {/* Where an empty box packs to (and Reset goes back to): the default
            folder's whole path, from the project's folder. Too long for its
            room, the path glides to its end and back; its label stays put. */}
        {draws.input &&
          (Client !== null ? (
            <Box key="pack-default-line" flexDirection="row" width="100%" height={1}>
              <Text size="caption" dimColor>
                {DEFAULT_LABEL}
              </Text>
              <Box key="pack-default-window" position="relative" overflow="hidden" flexGrow={1} minWidth={0} height={1}>
                <Box position="absolute" top={0} left={0} width={GLIDE_LAYER} height={1} flexDirection="row">
                  <Client key="folio-pack-default" module="./glide.tsx" props={{ text: shownDefault, room: Math.max(1, room - DEFAULT_LABEL.length) }} />
                </Box>
              </Box>
            </Box>
          ) : (
            <Text size="caption" dimColor>
              {DEFAULT_LABEL}
              {shownDefault}
            </Text>
          ))}
        {reach === 'missing' && (
          <Text size="caption" color={WARN}>
            Can't reach this folder now: connect the drive, or change it.
          </Text>
        )}
        {reach === 'new' && (
          <Text size="caption" dimColor>
            Folio makes this folder when it packs.
          </Text>
        )}
        {zip(`${names.pack}.zip`, `about ${bytesText(Math.round(packBytes * ZIP_SHARE))}`)}
        {filesSize > 0 && zip(`${names.files}.zip`, bytesText(filesSize))}
      </Box>
      <Box flexDirection="row" justifyContent="flex-end" alignItems="center" gap="xs" marginTop="lg">
        {/* In the row's empty left end, so nothing moves for it. */}
        {lastPacked !== undefined && (
          <Box flexGrow={1} minWidth={0}>
            <Text key="pack-last" size="caption" dimColor wrap="truncate-end">
              {`Last packed ${whenText(lastPacked, false)}`}
            </Text>
          </Box>
        )}
        <Button key="pack-close" label="Close" onPress={closePack} />
        {/* Pressed once, it says so at once and takes no second press: it
            reads Packing… while Folio writes the pack and Claude zips it, and
            Packed only once the zips are there, until the panel opens again. */}
        <Button
          key="pack-up"
          label={packedState === 'packing' ? 'Packing…' : packedState === 'done' ? 'Packed ✓' : 'Pack up'}
          variant={packedState === null ? 'primary' : 'secondary'}
          onPress={() => {
            // A second press before the panel redraws finds the pack under way.
            if (packedState !== null || isPackBusy()) return
            // The form as it stands: a tick or a name changed since this was drawn counts.
            const now = formNow() ?? draft
            const packing = packUp($, { ...now, name: packTitle(now) })
            void update($, packed, () => 'packing' as const)
            packing.catch((err: unknown) => {
              void update($, packed, () => null)
              $.ui.toast(`Folio couldn't pack: ${errorText(err)}`)
            })
          }}
        />
      </Box>
    </Box>
  )
}
