// PulseWise · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Holds: which chat this is: its session, project, folders and title, and the engine's clock.
// Needs: model.
// Gives: session, home, project, chatTitle, focusedAt and the rest (read anywhere, changed only here), learnChat, learnProject, setOwnRecord, clockNow.

import type { Api } from './model'

export let session = ''
export let host = ''
export let jobsDir = ''

export let home = ''
export let appData = ''
export let localAppData = ''
// This chat's project folder: a chat in another folder names its folder on its row under "Other pulses".
export let project = ''
// This chat's title, from the app's own record of this chat.
export let chatTitle = ''

// When the person last opened this chat, from the app's record of it.
export let focusedAt: number | null = null

/** A reload starts from a clean slate: who and where this chat is. */
export function resetChat() {
  session = ''
  host = ''
  jobsDir = ''
  home = ''
  appData = ''
  project = ''
  chatTitle = ''
  localAppData = ''
  focusedAt = null
}

/** Which chat this is, and the person's folders. */
export async function learnChat($: Api) {
  session = await $.session.id()
  host = (await $.env.get('CLAUDE_CODE_HOST_SESSION_ID')) ?? ''
  appData = ((await $.env.get('APPDATA')) ?? '').replace(/\\/g, '/')
  // On Windows the person's folder is USERPROFILE, whatever HOME says: the helper (Python) goes by it too.
  const [profile, unixHome] = [await $.env.get('USERPROFILE'), await $.env.get('HOME')]
  home = ((appData ? (profile ?? unixHome) : (unixHome ?? profile)) ?? '').replace(/\\/g, '/')
}

/** The rest of where this chat runs: its project and the jobs folder. */
export async function learnProject($: Api) {
  localAppData = ((await $.env.get('LOCALAPPDATA')) ?? '').replace(/\\/g, '/')
  project = await $.session.root().catch(() => '')
  jobsDir = `${home}/.claude/progress/jobs`
}

/** What the app's own record of this chat says (readRecords). */
export function setOwnRecord(own: { title: string; focusedAt: number | null }) {
  chatTitle = own.title
  focusedAt = own.focusedAt
}

/** A project folder's last name: the part after its last slash or backslash (".../My Site" gives "My Site"). */
export const folderName = (path: string) => path.split(/[\\/]/).filter(Boolean).pop() ?? ''

/** The engine's clock (the one its timers run on), or the system's where the engine can't say. */
export function clockNow($: Api): Promise<number> {
  return Promise.resolve()
    .then(() => $.clock.now())
    .catch(() => Date.now())
}
