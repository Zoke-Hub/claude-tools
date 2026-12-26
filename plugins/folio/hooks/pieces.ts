// Folio · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// A saved file whose list grows with the chat (the index's chunks, the ledger's items), kept in pieces the engine can read and write.
// Needs: storefiles.
// Gives: FILE_LIMIT, fitsFile, PIECE_ITEMS, isPieced, pieceName, piecesOf, joinPieces, pieceList, morePieces, readWhole.

import type { EngineInterface } from 'claude-code'

import { isRecord, parsed, readJson } from './storefiles'

// The engine reads and writes at most 4 MiB of a file at once.
export const FILE_LIMIT = 4 * 1024 * 1024

// Whether a text fits in one file, by its bytes: a letter of another alphabet takes two to four.
export function fitsFile(text: string, limit = FILE_LIMIT): boolean {
  if (text.length > limit) return false
  if (text.length * 3 <= limit) return true
  let bytes = 0
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    // Each half of a pair is two of its four bytes.
    bytes += c < 0x80 ? 1 : c < 0x800 || (c >= 0xd800 && c < 0xe000) ? 2 : 3
  }

  return bytes <= limit
}

// The most items one file holds. A ledger item is about 190 characters and a
// chunk in the index about 330, so a piece stays under 2 million characters. A
// list this long or shorter is one file, as it always was; a longer one goes
// on in <name>.1.json, <name>.2.json…, and the first file says how many
// (`more`). The pieces are cut by count: items are added at the end, so only
// the last piece changes as the chat grows.
export const PIECE_ITEMS = 5_000

// No list comes near this many: a file that says more is damaged, or not Folio's.
const MOST_PIECES = 1_000

export const isPieced = (list: readonly unknown[]) => list.length > PIECE_ITEMS

export const pieceName = (path: string, n: number) => path.replace(/\.json$/, `.${n}.json`)

// A value's files, the first one first: written in that order, a write cut
// short can leave an item in two pieces (read once, see joinPieces), never in none.
export function piecesOf(path: string, value: Readonly<Record<string, unknown>>, key: string, textOf: (x: unknown) => string = x => JSON.stringify(x)): Array<[string, string]> {
  const list = value[key]
  if (!Array.isArray(list) || !isPieced(list)) return [[path, textOf(value)]]
  const more = Math.ceil(list.length / PIECE_ITEMS) - 1

  return Array.from({ length: more + 1 }, (_, n): [string, string] => {
    const items = list.slice(n * PIECE_ITEMS, (n + 1) * PIECE_ITEMS)

    return n === 0 ? [path, textOf({ ...value, more, [key]: items })] : [pieceName(path, n), textOf({ [key]: items })]
  })
}

// A first piece with the items of the rest behind its own. `read` gives a
// piece's list, or null when it can't be read: its items are left out.
export async function joinPieces<T extends object>(path: string, first: T, key: string, read: (path: string) => Promise<unknown[] | null>): Promise<T> {
  const { more, ...value } = first as Record<string, unknown>
  if (typeof more !== 'number' || !Array.isArray(value[key])) return first
  const rest = await Promise.all(Array.from({ length: Math.min(more, MOST_PIECES) }, (_, i) => read(pieceName(path, i + 1))))
  const seen = new Set<unknown>()
  const items = [value[key] as unknown[], ...rest.map(r => r ?? [])].flat().filter(x => {
    const id = isRecord(x) ? x.id : undefined
    if (id === undefined) return true
    if (seen.has(id)) return false
    seen.add(id)

    return true
  })

  return { ...value, [key]: items } as T
}

// The list a piece's text holds; null when it isn't one of Folio's pieces.
export function pieceList(text: string, key: string): unknown[] | null {
  const value = parsed<Record<string, unknown>>(text)

  return isRecord(value) && Array.isArray(value[key]) ? value[key] : null
}

// The further files on disk of a list whose first is damaged, by name, with their texts.
export async function morePieces($: EngineInterface, dir: string, name: string): Promise<Array<[string, string]>> {
  const out: Array<[string, string]> = []
  for (let n = 1; n <= MOST_PIECES; n++) {
    const file = pieceName(`${name}.json`, n)
    const text = await $.fs.read(`${dir}/${file}`).catch(() => null)
    if (text === null) break
    out.push([file, text])
  }

  return out
}

// A JSON file in one piece or several, as one value; null when its first can't be read.
export async function readWhole<T extends object>($: EngineInterface, path: string, key: string): Promise<T | null> {
  const first = await readJson<T>($, path)
  if (first === null) return null

  return joinPieces(path, first, key, async p => pieceList((await $.fs.read(p).catch(() => null)) ?? '', key))
}
