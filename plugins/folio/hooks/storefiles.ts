// Folio · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Where Folio keeps its files, and a saved file read safely.
// Needs: paths.
// Gives: homeDir, isRecord, parsed, readJson, folioDir, sessionsDir.

import type { EngineInterface } from 'claude-code'

import { slash } from './paths'

// The home folder, on any system: Windows sets USERPROFILE, not HOME.
export async function homeDir($: EngineInterface): Promise<string> {
  return slash((await $.env.get('HOME')) ?? (await $.env.get('USERPROFILE')) ?? '')
}

export const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)

// A JSON text's value; null when it can't be read.
export function parsed<T>(text: string): T | null {
  try {
    return JSON.parse(text) as T
  } catch {
    return null
  }
}

// A JSON file's contents; null when it is missing or can't be read.
export async function readJson<T>($: EngineInterface, path: string): Promise<T | null> {
  const text = await $.fs.read(path).catch(() => null)

  return text === null ? null : parsed<T>(text)
}

// Where Folio keeps every chat's summaries and originals.
export function folioDir(home: string): string {
  return `${home}/.claude/folio`
}

export function sessionsDir(home: string): string {
  return `${folioDir(home)}/sessions`
}
