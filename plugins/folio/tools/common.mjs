// Folio · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// What the scripts in tools/ share: Folio's saving model loaded from its .ts
// file, and a chat's lines in Folio's log.

import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))

// hooks/saving.ts, read directly (Node 22.18 or later). On an older Node 22 the
// calling script (`script`: its import.meta.url) starts itself again with
// --experimental-strip-types.
export async function loadModel(script) {
  try {
    return await import(pathToFileURL(join(here, '..', 'hooks', 'saving.ts')).href)
  } catch (err) {
    if (process.env.FOLIO_STRIPPED !== '1' && /ERR_UNKNOWN_FILE_EXTENSION|Unknown file extension/.test(String(err?.code ?? err))) {
      const again = spawnSync(process.execPath, ['--experimental-strip-types', '--no-warnings', fileURLToPath(script), ...process.argv.slice(2)], { stdio: 'inherit', env: { ...process.env, FOLIO_STRIPPED: '1' } })
      process.exit(again.status ?? 1)
    }
    throw err
  }
}

// The chat's lines in Folio's log, day by day, oldest first (rereads.ts logLinesOf).
export function logLines(dir, chat) {
  if (!existsSync(dir)) return []
  const lines = []
  for (const day of readdirSync(dir, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name).sort()) {
    const file = join(dir, day, `${chat}.jsonl`)
    if (existsSync(file)) lines.push(...readFileSync(file, 'utf8').split('\n'))
  }

  return lines
}
