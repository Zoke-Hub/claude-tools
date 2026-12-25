// PulseWise · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Holds: the progress helper put in ~/.claude/progress, and the note that an update waits for a restart.
// Needs: chat, model, writer.
// Gives: installHelper, noteLoaded, checkUpdated, RESTART_TEXT.

import { home } from './chat'
import { tell } from './model'
import type { Api } from './model'
import { mutate } from './writer'

// The helper ships inside the plugin; its stable home is ~/.claude/progress, where scripts and briefs name it.
// Put there when missing or older than the bundled copy (progress.py's HELPER_VERSION line). progress.py goes last: a
// script that starts meanwhile never finds the new one without the files it needs.
const HELPER_FILES = ['progress_files.py', 'progress_cli.py', 'demo.py', 'progress.py']
const helperVersion = (text: string) => Number(/^HELPER_VERSION\s*=\s*(\d+)/m.exec(text)?.[1] ?? 0)

export async function installHelper($: Api) {
  if (!home) return
  const from = `${$.plugin.root}/progress`
  const to = `${home}/.claude/progress`
  const bundled = await $.fs.read(`${from}/progress.py`).catch(() => '')
  if (!bundled) return
  const installed = (await $.fs.exists(`${to}/progress.py`)) ? await $.fs.read(`${to}/progress.py`).catch(() => '') : ''
  if (installed && helperVersion(String(installed)) >= helperVersion(String(bundled))) return
  const texts = await Promise.all(HELPER_FILES.map(file => $.fs.read(`${from}/${file}`).then(String).catch(() => '')))
  if (!texts.every(Boolean)) return
  for (const [i, file] of HELPER_FILES.entries()) await $.fs.write(`${to}/${file}`, texts[i] ?? '')
}

/*
 * An update the running copy can't take over: the hook file on disk is no longer the one this copy was loaded from, or
 * the helper in ~/.claude/progress is newer than the one this copy ships with, for UPDATE_GRACE_MS (a reload of the
 * code by the app, which loads the new file, comes well within it). Then the person and Claude are told once, plainly,
 * that a restart loads it.
 */
const UPDATE_CHECK_MS = 30_000
const UPDATE_GRACE_MS = 60_000
export const RESTART_TEXT = 'PulseWise was updated: restart Claude to load it.'
let loadedHook: number | null = null
let loadedHelper = 0
let lastUpdateCheck = 0
let outdatedSince: number | null = null
let isRestartTold = false

/** A short fingerprint of a file's text, to tell one copy of it from another. */
const fingerprint = (text: string) => {
  let h = 5381
  for (let i = 0; i < text.length; i += 1) h = ((h << 5) + h + text.charCodeAt(i)) | 0
  return h
}

/** The mod's code on disk, all its files in name order: '' when it can't be read whole (nothing is told from that). */
async function hookText($: Api): Promise<string> {
  const dir = `${$.plugin.root}/hooks`
  const listed = await $.fs.list(dir).catch(() => [])
  const names = new Set(['register.tsx', ...listed.filter(one => one.kind === 'file' && /\.tsx?$/.test(one.name)).map(one => one.name)])
  const texts = await Promise.all([...names].sort().map(name => $.fs.read(`${dir}/${name}`).then(String).catch(() => '')))
  return texts.every(Boolean) ? texts.join('\n') : ''
}

/** What this copy was loaded from: its hook files and the helper it ships with. */
export async function noteLoaded($: Api) {
  outdatedSince = null
  lastUpdateCheck = 0
  isRestartTold = false
  const hook = await hookText($)
  loadedHook = hook ? fingerprint(hook) : null
  loadedHelper = helperVersion(String(await $.fs.read(`${$.plugin.root}/progress/progress.py`).catch(() => '')))
}

/** True when an update is on disk that this running copy didn't load (see above); false when it can't tell. */
async function isOutdated($: Api): Promise<boolean> {
  const hook = loadedHook === null ? '' : await hookText($)
  if (hook && fingerprint(hook) !== loadedHook) return true
  if (!home || !loadedHelper) return false
  const helper = String(await $.fs.read(`${home}/.claude/progress/progress.py`).catch(() => ''))
  return helperVersion(helper) > loadedHelper
}

/** Every UPDATE_CHECK_MS: an update this copy can't take over is said once, to the person (a toast) and to Claude. */
export async function checkUpdated($: Api, now: number) {
  if (isRestartTold || now - lastUpdateCheck < UPDATE_CHECK_MS) return
  lastUpdateCheck = now
  if (!(await isOutdated($))) {
    outdatedSince = null
    return
  }
  outdatedSince ??= now
  if (now - outdatedSince < UPDATE_GRACE_MS) return
  isRestartTold = true
  void Promise.resolve($.ui.toast(RESTART_TEXT)).catch(() => undefined)
  await mutate($, m => {
    tell(m, `${RESTART_TEXT} Tell the person so in your next message; the bar may not show until then.`)
    return true
  })
}
